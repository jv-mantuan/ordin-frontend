import type { APIRequestContext, Locator, Page } from '@playwright/test'
import { answerConfirm, E2E_API_URL, E2E_USER, expect, test, uniqueName } from './fixtures'

/**
 * Tokens that connect an AI assistant, and what it did. A person can have 5 active tokens and every test is the
 * same person: one test at a time per project, each taking its own tokens away, keeps the suite under that.
 */
test.describe.configure({ mode: 'default' })

const AUTH = { Authorization: 'Bearer e2e' }
const KEYS = `${E2E_API_URL}/v1/access-keys`
const MCP_URL = `${E2E_API_URL}/mcp`
/** For the tests that do not need a real token. */
const FAKE_TOKEN = `ordin_${'Ab3_'.repeat(10)}xyz`

interface Key { id: string; name: string; token: string }

const created = { keyNames: [] as string[], categories: [] as string[] }

/** A name whose token is revoked when the test ends, even if it fails halfway. */
function keyName(name: string) {
  created.keyNames.push(name)
  return name
}

async function listKeys(request: APIRequestContext): Promise<Key[]> {
  return (await (await request.get(KEYS, { headers: AUTH })).json()).data
}

test.afterEach(async ({ request }) => {
  const names = created.keyNames.splice(0)
  if (names.length > 0) {
    for (const key of await listKeys(request)) {
      if (names.includes(key.name)) await request.delete(`${KEYS}/${key.id}`, { headers: AUTH })
    }
  }
  for (const id of created.categories.splice(0)) await request.delete(`${E2E_API_URL}/v1/categories/${id}`, { headers: AUTH })
})

async function createKeyViaApi(request: APIRequestContext, name: string): Promise<Key> {
  const res = await request.post(KEYS, { headers: AUTH, data: { name: keyName(name), canWrite: true, canManageUsers: false, expiresInDays: 30 } })
  expect(res.ok(), await res.text()).toBeTruthy()
  return (await res.json()).data
}

const callMcp = (request: APIRequestContext, token: string, tool: string, args: object) =>
  request.post(MCP_URL, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json, text/event-stream' },
    data: { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: tool, arguments: args } },
  })

/** Creates a category as an assistant would. */
async function createCategoryViaMcp(request: APIRequestContext, token: string, name: string): Promise<string> {
  const res = await callMcp(request, token, 'criar_categoria', { nome: name })
  expect(res.ok(), await res.text()).toBeTruthy()
  const { result } = await res.json()
  expect(result.isError, JSON.stringify(result)).toBeFalsy()
  const { id } = JSON.parse(result.content[0].text) as { id: string }
  created.categories.push(id)
  return id
}

/** Replaces the clipboard: the real one is shared by everything that runs at the same time. */
async function mockClipboard(page: Page, mode: 'works' | 'refused' | 'missing') {
  await page.addInitScript((mode) => {
    const copied: string[] = []
    Object.assign(window, { copied })
    const writeText = (text: string) => (mode === 'works' ? Promise.resolve(void copied.push(text)) : Promise.reject(new Error('refused')))
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: mode === 'missing' ? undefined : { writeText } })
  }, mode)
}
const copiedTexts = (page: Page) => page.evaluate(() => (window as unknown as { copied: string[] }).copied)

/** Answers the creation without creating anything. Returns the bodies sent. */
async function mockCreation(page: Page) {
  const sent: Record<string, unknown>[] = []
  await page.route('**/v1/access-keys', async (route) => {
    if (route.request().method() !== 'POST') return route.fallback()
    const body = route.request().postDataJSON() as Record<string, unknown>
    sent.push(body)
    await new Promise((r) => setTimeout(r, 300))
    await route.fulfill({
      status: 201,
      json: {
        data: { ...body, id: 'x', hint: 'z', expiresAt: '2030-01-01T00:00:00.000Z', lastUsedAt: null, createdAt: '2029-01-01T00:00:00.000Z', token: FAKE_TOKEN },
        metadata: { requestId: 'x', timestamp: '' },
      },
    })
  })
  return sent
}

async function mockPermissions(page: Page, permissions: string[]) {
  await page.route('**/v1/me', (route) =>
    route.fulfill({ json: { data: { ...E2E_USER, permissions, createdAt: '2026-01-01T00:00:00.000Z' } } }),
  )
}

const envelope = (data: unknown) => ({ json: { data, metadata: { requestId: 'x', timestamp: '' } } })
const MOCK_KEY = { id: 'k', name: 'Muse do celular', hint: 'a8F2', canWrite: true, canManageUsers: false, expiresAt: '2100-01-01T00:00:00.000Z', lastUsedAt: null, createdAt: '2026-01-01T00:00:00.000Z' }
const mockAction = (id: string) => ({ id, kind: 'create_category', summary: `Criou a categoria "${id}"`, keyName: 'Muse', doneAt: '2026-12-01T12:00:00.000Z', undoneAt: null as string | null, canUndo: true })

/** Goes to a screen without reloading the app, which would empty its cache. */
const openScreen = (page: Page, name: string | RegExp) => page.getByRole('link', { name }).filter({ visible: true }).first().click()

const section = (page: Page) => page.getByRole('region', { name: 'Conectar uma IA' })
const keyRow = (page: Page, name: string) => page.getByRole('list', { name: 'Tokens' }).getByRole('listitem').filter({ hasText: name })
const actionRow = (page: Page, text: string) => page.getByRole('list', { name: 'Últimas ações da IA' }).getByRole('listitem').filter({ hasText: text })
const tokenDialog = (page: Page) => page.getByRole('dialog', { name: 'Token criado' })

async function openForm(page: Page): Promise<Locator> {
  await page.goto('/perfil')
  await section(page).getByRole('button', { name: 'Criar token' }).click()
  const form = page.getByRole('dialog', { name: 'Criar token' })
  await expect(form.getByLabel('Nome')).toBeFocused()
  return form
}

const submit = (form: Locator) => form.getByRole('button', { name: 'Criar token' }).click()

test('creates a token, shows it once and copies it', async ({ page, request }, testInfo) => {
  const name = keyName(uniqueName(testInfo, 'Muse'))
  const logs: string[] = []
  page.on('console', (message) => logs.push(message.text()))
  await mockClipboard(page, 'works')
  const form = await openForm(page)

  await submit(form)
  await expect(form.getByRole('alert')).toHaveText('Dê um nome ao token')
  await form.getByLabel('Nome').fill(name)
  await submit(form)

  const dialog = tokenDialog(page)
  const token = await dialog.getByText(/^ordin_/).innerText()
  // It cannot be seen again, so only its own button closes it.
  await page.keyboard.press('Escape')
  await page.mouse.click(5, 5)
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: 'Copiar token' }).click()
  await expect(dialog.getByText('Copiado')).toBeVisible()
  expect(await copiedTexts(page)).toEqual([token])
  expect((await callMcp(request, token, 'listar_categorias', {})).ok(), 'the token works').toBeTruthy()

  await dialog.getByRole('button', { name: 'Fechar' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(section(page).getByRole('button', { name: 'Criar token' })).toBeFocused()
  await expect(keyRow(page, name)).toContainText(`····${token.slice(-4)}`)
  await expect(keyRow(page, name)).toContainText('consultar e registrar')
  await expect(keyRow(page, name)).toContainText(/Vence em \d\d\/\d\d\/\d{4}/)
  const leftovers = await page.evaluate(() => [document.documentElement.outerHTML, location.href, JSON.stringify({ ...localStorage }), JSON.stringify({ ...sessionStorage })].join())
  expect(leftovers + logs.join()).not.toContain(token)
})

for (const mode of ['refused', 'missing'] as const) {
  test(`without the clipboard (${mode}), the token is selected to be copied by hand`, async ({ page }) => {
    await mockClipboard(page, mode)
    await mockCreation(page)
    const form = await openForm(page)
    await form.getByLabel('Nome').fill('Muse')
    await submit(form)
    await tokenDialog(page).getByRole('button', { name: 'Copiar token' }).click()
    await expect(tokenDialog(page).getByText('Não foi possível copiar. O texto está selecionado: copie-o você mesmo.')).toBeVisible()
    expect(await page.evaluate(() => getSelection()?.toString())).toBe(FAKE_TOKEN)
  })
}

test('creates only one token on a double press', async ({ page }) => {
  const sent = await mockCreation(page)
  const form = await openForm(page)
  await form.getByLabel('Nome').fill('Dupla')
  // Both presses land before React can redraw the button as disabled.
  await form.getByRole('button', { name: 'Criar token' }).evaluate((el: HTMLButtonElement) => { el.click(); el.click() })
  await expect(tokenDialog(page)).toBeVisible()
  expect(sent).toEqual([{ name: 'Dupla', canWrite: true, canManageUsers: false, expiresInDays: 90 }])
})

test('the second half of a double press does not close the dialog with the token', async ({ page }) => {
  await page.clock.install()
  await mockCreation(page)
  const form = await openForm(page)
  await form.getByLabel('Nome').fill('Rápido')
  await page.clock.pauseAt(Date.now() + 60_000)
  await submit(form)
  const close = tokenDialog(page).getByRole('button', { name: 'Fechar' })
  await expect(close).toBeDisabled()
  await page.clock.runFor(600)
  await close.click()
  await expect(tokenDialog(page)).toHaveCount(0)
})

test('a token created without an answer appears on the list, with an explanation', async ({ page }, testInfo) => {
  const name = keyName(uniqueName(testInfo, 'Perdido'))
  await page.route('**/v1/access-keys', async (route) => {
    if (route.request().method() !== 'POST') return route.fallback()
    await route.fetch()
    await route.abort()
  })
  const form = await openForm(page)
  await form.getByLabel('Nome').fill(name)
  await submit(form)
  await expect(form).toHaveCount(0)
  await expect(section(page).getByRole('alert')).toContainText('não sabemos se o token foi criado')
  await expect(keyRow(page, name)).toBeVisible()
})

test('a refused creation keeps the form and says why', async ({ page }) => {
  const message = 'Você já tem 5 tokens ativos. Revogue um para criar outro.'
  await page.route('**/v1/access-keys', (route) =>
    route.request().method() === 'POST' ? route.fulfill({ status: 409, json: { message } }) : route.fallback(),
  )
  const form = await openForm(page)
  await form.getByLabel('Nome').fill('Sexto')
  await submit(form)
  await expect(form.getByRole('alert')).toHaveText(message)
  await expect(form.getByLabel('Nome')).toHaveValue('Sexto')
})

test('the text for Muse has the address and not the token', async ({ page }) => {
  await mockClipboard(page, 'works')
  await mockCreation(page)
  const form = await openForm(page)
  await form.getByLabel('Nome').fill('Muse')
  await submit(form)
  await tokenDialog(page).getByRole('button', { name: 'Copiar texto' }).click()
  await expect(tokenDialog(page).getByText('Copiado')).toBeVisible()
  expect(await copiedTexts(page)).toEqual([[
    'Crie um conector personalizado para este servidor MCP:',
    'Nome: Ordin',
    'Transporte: streamable HTTP remoto',
    `URL: ${MCP_URL}`,
    'Autenticação: cabeçalho Authorization: Bearer <token>',
    'Peça o token pelo campo seguro de credenciais, não pelo chat.',
    'Antes de confirmar qualquer alteração ou exclusão, mostre o resumo e espere meu sim.',
  ].join('\n')])
})

test('revokes after the app dialog', async ({ page, request }, testInfo) => {
  const key = await createKeyViaApi(request, uniqueName(testInfo, 'Antigo'))
  await page.goto('/perfil')
  const row = keyRow(page, key.name)
  await expect(row).toContainText('nunca usado')

  await row.getByRole('button', { name: `Revogar ${key.name}` }).click()
  await answerConfirm(page, 'Cancelar')
  await expect(row).toBeVisible()
  expect((await callMcp(request, key.token, 'listar_categorias', {})).status()).toBe(200)
  await page.reload()
  await expect(row).toContainText('usado hoje')

  await row.getByRole('button', { name: `Revogar ${key.name}` }).click()
  await answerConfirm(page, 'Revogar')
  await expect(row).toHaveCount(0)
  // The button is gone: the focus stays in the section instead of going back to the top of the page.
  await expect(section(page)).toBeFocused()
  expect((await callMcp(request, key.token, 'listar_categorias', {})).status()).toBe(401)
})

test('an expired token says so and can still be revoked', async ({ page }) => {
  const expired = { id: 'old', name: 'Vencido', hint: 'a8F2', canWrite: false, canManageUsers: false, expiresAt: '2026-03-01T02:00:00.000Z', lastUsedAt: '2026-02-28T12:00:00.000Z', createdAt: '2026-01-01T00:00:00.000Z' }
  await page.route('**/v1/access-keys', (route) => route.fulfill({ json: { data: [expired], metadata: { requestId: 'x', timestamp: '' } } }))
  await page.goto('/perfil')
  // 02:00 UTC is still the day before in Brazil.
  await expect(keyRow(page, 'Vencido')).toContainText('Venceu em 28/02/2026 · usado em 28/02/2026')
  await expect(keyRow(page, 'Vencido')).toContainText('só consultar')
  await expect(keyRow(page, 'Vencido').getByRole('button', { name: 'Revogar Vencido' })).toBeEnabled()
})

test('lists an action made through /mcp and undoes it', async ({ page, request }, testInfo) => {
  const key = await createKeyViaApi(request, uniqueName(testInfo, 'Muse'))
  const category = uniqueName(testInfo, 'Viagem')
  await createCategoryViaMcp(request, key.token, category)

  // The category is on screen before, so a list kept in the cache would still show it after.
  await page.goto('/categorias')
  await expect(page.getByText(category).first()).toBeVisible()
  await page.getByRole('link', { name: /Perfil/ }).filter({ visible: true }).first().click()

  const row = actionRow(page, category)
  await expect(row).toContainText(`Criou a categoria "${category}"`)
  await expect(row).toContainText(key.name)
  await row.getByRole('button', { name: 'Desfazer' }).click()
  await expect(page.getByRole('alertdialog')).toContainText(`O que ela criou será excluído, e não dá para refazer. Ação: Criou a categoria "${category}"`)
  await answerConfirm(page, 'Cancelar')
  await row.getByRole('button', { name: 'Desfazer' }).click()
  await answerConfirm(page, 'Desfazer')
  await expect(row).toContainText('Desfeita em')
  await expect(row.getByRole('button', { name: 'Desfazer' })).toHaveCount(0)

  await page.getByRole('link', { name: 'Categorias' }).filter({ visible: true }).first().click()
  await expect(page.getByRole('heading', { name: 'Categorias', exact: true })).toBeVisible()
  await expect(page.getByText(category)).toHaveCount(0)
})

test('shows why an undo was refused', async ({ page, request }, testInfo) => {
  const key = await createKeyViaApi(request, uniqueName(testInfo, 'Muse'))
  const category = uniqueName(testInfo, 'Casa')
  const id = await createCategoryViaMcp(request, key.token, category)
  const renamed = await request.put(`${E2E_API_URL}/v1/categories/${id}`, { headers: AUTH, data: { name: `${category} 2` } })
  expect(renamed.ok(), await renamed.text()).toBeTruthy()

  await page.goto('/perfil')
  const row = actionRow(page, category)
  const answer = page.waitForResponse('**/v1/ai-actions/*/undo')
  await row.getByRole('button', { name: 'Desfazer' }).click()
  await answerConfirm(page, 'Desfazer')
  const response = await answer
  expect(response.status()).toBe(409)
  await expect(page.getByText((await response.json()).message)).toBeVisible()
  await expect(row.getByRole('button', { name: 'Desfazer' })).toBeEnabled()
})

test('user management appears only for a master, off by default', async ({ page }) => {
  const sent = await mockCreation(page)
  const form = await openForm(page)
  const write = form.getByRole('switch', { name: 'Registrar e alterar' })
  const manage = form.getByRole('switch', { name: 'Gerir usuários' })
  await expect(write).toHaveAccessibleDescription(/Desligado, a IA só consulta/)
  await expect(manage).toHaveAccessibleDescription(/nomes e e-mails deles serão enviados à empresa da IA/)
  await expect(write).toBeChecked()
  await expect(manage).not.toBeChecked()
  await manage.click()
  await expect(manage).toBeChecked()
  // It needs the other one.
  await write.click()
  await expect(manage).not.toBeChecked()
  await expect(manage).toBeDisabled()
  await write.click()
  await expect(manage).not.toBeChecked()
  await manage.click()
  await form.getByRole('button', { name: '30 dias' }).click()
  await form.getByLabel('Nome').fill('Completo')
  await submit(form)
  await expect(tokenDialog(page)).toBeVisible()
  expect(sent).toEqual([{ name: 'Completo', canWrite: true, canManageUsers: true, expiresInDays: 30 }])

  await mockPermissions(page, ['basic', 'services'])
  const limited = await openForm(page)
  await expect(limited.getByRole('switch', { name: 'Registrar e alterar' })).toBeVisible()
  await expect(limited.getByRole('switch', { name: 'Gerir usuários' })).toHaveCount(0)
})

test('losing master with the form open no longer asks for user management', async ({ page }) => {
  let permissions = ['master']
  await page.route('**/v1/me', (route) => route.fulfill(envelope({ ...E2E_USER, permissions, createdAt: '2026-01-01T00:00:00.000Z' })))
  const sent: unknown[] = []
  await page.route('**/v1/access-keys', (route) => {
    if (route.request().method() !== 'POST') return route.fallback()
    const { canManageUsers } = route.request().postDataJSON() as { canManageUsers: boolean }
    sent.push(canManageUsers)
    if (canManageUsers) return route.fulfill({ status: 403, json: { message: 'Você não tem permissão para acessar esta área.' } })
    return route.fulfill({ status: 201, ...envelope({ ...MOCK_KEY, token: FAKE_TOKEN }) })
  })
  const form = await openForm(page)
  const manage = form.getByRole('switch', { name: 'Gerir usuários' })
  await manage.click()
  await form.getByLabel('Nome').fill('Muse')
  permissions = ['basic']
  await submit(form)
  // The refusal makes the app read the permissions again.
  await expect(manage).toHaveCount(0)
  await submit(form)
  await expect(tokenDialog(page)).toBeVisible()
  expect(sent).toEqual([true, false])
})

test('the section is hidden without basic', async ({ page }) => {
  const requests: string[] = []
  page.on('request', (r) => /\/v1\/(access-keys|ai-actions)/.test(r.url()) && requests.push(r.url()))
  await mockPermissions(page, ['services'])
  await page.goto('/perfil')
  await expect(page.getByLabel('Nome')).toBeVisible()
  await expect(section(page)).toHaveCount(0)
  expect(requests).toEqual([])
})

test('a failure to load is not shown as an empty list', async ({ page }) => {
  await page.route(/\/v1\/(access-keys|ai-actions)/, (route) => route.fulfill({ status: 500, json: { message: 'Erro interno' } }))
  await page.goto('/perfil')
  await expect(page.getByText('Não foi possível carregar os tokens.')).toBeVisible()
  await expect(page.getByText('Não foi possível carregar as ações.')).toBeVisible()
})

test('an outdated token list says so and can be refreshed', async ({ page }) => {
  let down = false
  await page.route('**/v1/access-keys', (route) => {
    if (route.request().method() === 'POST') {
      down = true
      return route.abort()
    }
    return down ? route.fulfill({ status: 500, json: { message: 'Erro interno' } }) : route.fulfill(envelope([MOCK_KEY]))
  })
  const form = await openForm(page)
  await form.getByLabel('Nome').fill('Perdido')
  await submit(form)
  const outdated = section(page).getByText('Não foi possível atualizar a lista de tokens.')
  await expect(outdated).toBeVisible()
  await expect(section(page).getByText(/não sabemos se o token foi criado/)).toBeVisible()
  await expect(keyRow(page, MOCK_KEY.name)).toBeVisible()

  down = false
  await section(page).getByRole('button', { name: 'Tentar de novo' }).click()
  await expect(outdated).toHaveCount(0)
  await expect(keyRow(page, MOCK_KEY.name)).toBeVisible()
  await expect(section(page)).toBeFocused()
})

test('an outdated list of actions says so and can be refreshed', async ({ page }) => {
  let down = false
  let actions: object[] = []
  await page.route('**/v1/ai-actions?*', (route) =>
    down ? route.fulfill({ status: 500, json: { message: 'Erro interno' } }) : route.fulfill(envelope({ items: actions, nextCursor: null })))
  await page.goto('/perfil')
  await expect(section(page).getByText('Nenhuma ação ainda.')).toBeVisible()
  await openScreen(page, 'Categorias')
  await expect(page.getByRole('heading', { name: 'Categorias', exact: true })).toBeVisible()

  down = true
  actions = [mockAction('Viagem')]
  await openScreen(page, /Perfil/)
  const outdated = section(page).getByText('Não foi possível atualizar as ações da IA.')
  await expect(outdated).toBeVisible()

  down = false
  await section(page).getByRole('button', { name: 'Tentar de novo' }).click()
  await expect(actionRow(page, 'Viagem')).toBeVisible()
  await expect(outdated).toHaveCount(0)
  await expect(section(page)).toBeFocused()
})

test('undoing a change does not speak of deleting', async ({ page }) => {
  const action = { ...mockAction('a'), kind: 'rename_category', summary: 'Renomeou a categoria "Casa" para "Lar".' }
  await page.route('**/v1/ai-actions?*', (route) => route.fulfill(envelope({ items: [action], nextCursor: null })))
  await page.goto('/perfil')
  await actionRow(page, 'Lar').getByRole('button', { name: 'Desfazer' }).click()
  await expect(page.getByRole('alertdialog')).toContainText(
    'Os dados voltam a ser como eram antes dela, e não dá para refazer. Ação: Renomeou a categoria "Casa" para "Lar".')
})

test('coming back to the profile reads the tokens again', async ({ page }) => {
  let lastUsedAt: string | null = null
  await page.route('**/v1/access-keys', (route) => route.fulfill(envelope([{ ...MOCK_KEY, lastUsedAt }])))
  await page.goto('/perfil')
  await expect(keyRow(page, MOCK_KEY.name)).toContainText('nunca usado')
  await openScreen(page, 'Categorias')
  await expect(page.getByRole('heading', { name: 'Categorias', exact: true })).toBeVisible()
  lastUsedAt = new Date().toISOString()
  await openScreen(page, /Perfil/)
  await expect(keyRow(page, MOCK_KEY.name)).toContainText('usado hoje')
})

test('an undo refreshes transactions, services and users', async ({ page }) => {
  const action = mockAction('Viagem')
  await page.route('**/v1/ai-actions?**', (route) => route.fulfill(envelope({ items: [action], nextCursor: null })))
  await page.route('**/v1/ai-actions/*/undo', (route) => {
    Object.assign(action, { undoneAt: '2026-12-02T12:00:00.000Z', canUndo: false })
    return route.fulfill(envelope(action))
  })
  const screens = [['Transações', 'transactions'], ['Serviços', 'services'], ['Usuários', 'users']] as const
  const reads: string[] = []
  page.on('request', (r) => {
    const path = /\/v1\/(transactions|services|users)(\?|$)/.exec(r.url())
    if (path) reads.push(path[1])
  })
  const visitAll = async () => {
    for (const [name] of screens) {
      await openScreen(page, name)
      await expect(page.getByRole('heading', { name, exact: true })).toBeVisible()
      await page.waitForLoadState('networkidle')
    }
  }
  await page.goto('/categorias')
  await visitAll()
  reads.length = 0
  // Still fresh: nothing is read again until something says it changed.
  await visitAll()
  expect(reads).toEqual([])

  await openScreen(page, /Perfil/)
  await actionRow(page, 'Viagem').getByRole('button', { name: 'Desfazer' }).click()
  await answerConfirm(page, 'Desfazer')
  await expect(actionRow(page, 'Viagem')).toContainText('Desfeita em')
  for (const [name, path] of screens) {
    await openScreen(page, name)
    await expect.poll(() => reads, `${path} read again`).toContain(path)
  }
})

test('"Carregar mais" shows the next page of actions', async ({ page }) => {
  // Without it, the next page only comes by pressing the button.
  await page.addInitScript(() => { Reflect.deleteProperty(window, 'IntersectionObserver') })
  const cursors: (string | null)[] = []
  await page.route('**/v1/ai-actions?**', (route) => {
    const cursor = new URL(route.request().url()).searchParams.get('cursor')
    cursors.push(cursor)
    return route.fulfill(envelope(cursor
      ? { items: [mockAction('Antiga')], nextCursor: null }
      : { items: Array.from({ length: 10 }, (_, i) => mockAction(`Nova ${i}`)), nextCursor: 'next' }))
  })
  await page.goto('/perfil')
  const rows = page.getByRole('list', { name: 'Últimas ações da IA' }).getByRole('listitem')
  await expect(rows).toHaveCount(10)
  await section(page).getByRole('button', { name: 'Carregar mais' }).click()
  await expect(rows).toHaveCount(11)
  await expect(rows.last()).toContainText('Antiga')
  await expect(section(page).getByRole('button', { name: 'Carregar mais' })).toHaveCount(0)
  expect(cursors.at(-1)).toBe('next')
})
