import { answerConfirm, createCategoryViaApi, E2E_API_URL, expect, test, uniqueName } from './fixtures'
import type { APIRequestContext, Page, TestInfo } from '@playwright/test'

/** What happens when the connection fails, or when the data changed in another tab or device. */

const AUTH = { Authorization: 'Bearer e2e' }
const NO_ANSWER = 'Sem resposta do servidor. Confira sua conexão e tente de novo.'
const openScreen = (page: Page, name: string) => page.getByRole('link', { name }).filter({ visible: true }).first().click()

// These rows would push those of other tests off the first page, so each test takes its own away.
// Services stay under "Todos", newest first: their dates are in 2001, to be at the end of it.
const created: { categories: string[]; services: string[] } = { categories: [], services: [] }

async function createCategory(request: APIRequestContext, name: string) {
  const category = await createCategoryViaApi(request, name)
  created.categories.push(category.id)
  return category
}

test.afterEach(async ({ request }) => {
  // Deleting a category deletes its transactions. Services can only be canceled.
  for (const id of created.categories.splice(0)) await request.delete(`${E2E_API_URL}/v1/categories/${id}`, { headers: AUTH })
  for (const id of created.services.splice(0)) await request.post(`${E2E_API_URL}/v1/services/${id}/cancel`, { headers: AUTH })
})

async function createViaApi(request: APIRequestContext, path: string, data: object) {
  const res = await request.post(`${E2E_API_URL}/v1/${path}`, { headers: AUTH, data })
  expect(res.ok(), await res.text()).toBeTruthy()
  const { id } = (await res.json()).data as { id: string }
  if (path === 'services') created.services.push(id)
  return { id }
}

const service = (name: string, date: string, extra: object = {}) => ({ name, date, amount: 100, receivedAmount: 0, expenses: 0, ...extra })

async function servicesNamed(request: APIRequestContext, name: string, day: string) {
  const res = await request.get(`${E2E_API_URL}/v1/services?limit=100&from=${day}&to=${day}`, { headers: AUTH })
  const services = ((await res.json()).data.items as { id: string; name: string; amount: number }[]).filter((s) => s.name === name)
  created.services.push(...services.map((s) => s.id))
  return services
}

test('offline, a screen not loaded yet says so instead of looking empty, and loads when back online', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()
  await page.context().setOffline(true)
  for (const [screen, message] of [
    ['Transações', 'Não foi possível carregar as transações.'],
    ['Serviços', 'Não foi possível carregar os serviços.'],
    ['Categorias', 'Não foi possível carregar as categorias.'],
    ['Usuários', 'Não foi possível carregar os usuários.'],
  ]) {
    await openScreen(page, screen)
    await expect(page.getByText(message)).toBeVisible()
  }
  await page.context().setOffline(false)
  await expect(page.getByRole('switch', { name: 'Master para Master', exact: true })).toBeVisible()
})

test('offline, saving explains the failure and the form can be closed', async ({ page, request }, testInfo) => {
  const category = await createCategory(request, uniqueName(testInfo, 'Cat offline'))
  await page.goto('/transacoes')
  await page.getByRole('button', { name: '+ Nova transação' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Descrição').fill('Sem rede')
  await dialog.getByLabel('Valor').fill('10,00')
  await dialog.getByLabel('Categoria').selectOption({ label: category.name })
  await page.context().setOffline(true)
  await dialog.getByRole('button', { name: 'Salvar' }).click()
  await expect(dialog.getByText(NO_ANSWER)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
})

test('a transaction that never reached the API is not taken for an equal one hidden by the filter', async ({ page, request }, testInfo) => {
  const category = await createCategory(request, uniqueName(testInfo, 'Cat escondida'))
  const name = uniqueName(testInfo, 'Escondida')
  await createViaApi(request, 'transactions', { name, amount: 10, type: 1, date: '2030-04-10T00:00:00Z', categoryId: category.id })
  await page.route(/\/v1\/transactions$/, (route) => (route.request().method() === 'POST' ? route.abort() : route.fallback()))
  await page.goto('/transacoes')
  await page.getByRole('button', { name: 'Receitas', exact: true }).click()
  await page.getByRole('button', { name: '+ Nova transação' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Descrição').fill(name)
  await dialog.getByLabel('Valor').fill('10,00')
  await dialog.getByLabel('Tipo').selectOption({ label: 'Despesa' })
  await dialog.getByLabel('Data').fill('2030-04-10')
  await dialog.getByLabel('Categoria').selectOption({ label: category.name })
  await dialog.getByRole('button', { name: 'Salvar' }).click()
  await expect(dialog.getByText(NO_ANSWER)).toBeVisible()
})

test('a service whose answer is lost is recognized, but not mistaken for an equal one', async ({ page, request }, testInfo) => {
  const name = uniqueName(testInfo, 'Perdido')
  // 'answer': applied, but that answer is lost. 'request': nothing gets there.
  let lose: 'answer' | 'request' | null = 'answer'
  await page.route(/\/v1\/services$/, async (route) => {
    if (route.request().method() !== 'POST' || !lose) return route.fallback()
    if (lose === 'answer') {
      lose = null
      await route.fetch()
    }
    await route.abort()
  })
  await page.goto('/servicos')
  const dialog = page.getByRole('dialog')
  const save = async () => {
    await page.getByRole('button', { name: '+ Novo serviço' }).click()
    await dialog.getByLabel('Nome').fill(name)
    await dialog.getByLabel('Data').fill('2001-02-11')
    await dialog.getByLabel('Valor', { exact: true }).fill('100,00')
    await dialog.getByRole('button', { name: 'Salvar' }).click()
  }
  await save()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByText('Serviço criado com sucesso!')).toBeVisible()
  expect(await servicesNamed(request, name, '2001-02-11')).toHaveLength(1)

  lose = 'request'
  await save()
  await expect(dialog.getByText(NO_ANSWER)).toBeVisible()
  expect(await servicesNamed(request, name, '2001-02-11')).toHaveLength(1)

  lose = null
  await dialog.getByRole('button', { name: 'Salvar' }).click()
  await expect(dialog).toHaveCount(0)
  expect(await servicesNamed(request, name, '2001-02-11')).toHaveLength(2)
})

/** Fills the open form (transactions or services) and saves. */
async function saveForm(page: Page, fields: { name: string; date?: string; amount?: string; category?: string }) {
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel(/^(Descrição|Nome)$/).fill(fields.name)
  if (fields.date) await dialog.getByLabel('Data').fill(fields.date)
  if (fields.amount) await dialog.getByLabel('Valor', { exact: true }).fill(fields.amount)
  if (fields.category) await dialog.getByLabel('Categoria').selectOption({ label: fields.category })
  await dialog.getByRole('button', { name: 'Salvar' }).click()
}

async function transactionsNamed(request: APIRequestContext, name: string, day: string) {
  const res = await request.get(`${E2E_API_URL}/v1/transactions?limit=100&from=${day}T00:00:00Z&to=${day}T00:00:01Z`, { headers: AUTH })
  return ((await res.json()).data.items as { id: string; name: string; amount: number }[]).filter((t) => t.name === name)
}

for (const { path, screen, button, day, named } of [
  { path: 'transactions', screen: '/transacoes', button: '+ Nova transação', day: '2030-04-14', named: transactionsNamed },
  { path: 'services', screen: '/servicos', button: '+ Novo serviço', day: '2001-02-14', named: servicesNamed },
]) {
  test(`${path}: a normal save is a single request`, async ({ page, request }, testInfo) => {
    const category = path === 'transactions' ? (await createCategory(request, uniqueName(testInfo, 'Cat normal'))).name : undefined
    const name = uniqueName(testInfo, 'Normal')
    const writes: string[] = []
    page.on('request', (r) => {
      if (r.url().includes(`/v1/${path}`) && ['POST', 'PUT'].includes(r.method())) writes.push(r.method())
    })
    await page.goto(screen)
    await page.getByRole('button', { name: button }).click()
    await saveForm(page, { name: `  ${name} `, date: day, amount: '1.234,56', category })
    await expect(page.getByRole('dialog')).toHaveCount(0)
    expect(await named(request, name, day)).toHaveLength(1)
    expect(writes).toEqual(['POST'])
  })

  test(`${path}: saving again after the connection dropped does not duplicate`, async ({ page, request }, testInfo) => {
    const category = path === 'transactions' ? (await createCategory(request, uniqueName(testInfo, 'Cat queda'))).name : undefined
    const name = uniqueName(testInfo, 'Queda')
    let first = true
    let failures = 0
    page.on('requestfailed', (failed) => {
      if (failed.method() === 'POST') failures++
    })
    await page.route(new RegExp(`/v1/${path}$`), async (route) => {
      if (route.request().method() !== 'POST' || !first) return route.fallback()
      first = false
      // Applied, but the whole connection goes down before the answer: repeating it fails too.
      await route.fetch()
      await page.context().setOffline(true)
      await route.abort()
    })
    await page.goto(screen)
    await page.getByRole('button', { name: button }).click()
    const dialog = page.getByRole('dialog')
    await saveForm(page, { name, date: day, amount: '100,00', category })
    await expect(dialog.getByText(NO_ANSWER)).toBeVisible()
    await dialog.getByRole('button', { name: 'Salvar' }).click()
    // Each save is tried twice. Reconnecting before the last one fails would let it through.
    await expect.poll(() => failures).toBe(4)
    await expect(dialog.getByRole('button', { name: 'Salvar' })).toBeEnabled()
    await expect(dialog.getByText(NO_ANSWER)).toBeVisible()
    await page.context().setOffline(false)
    await dialog.getByRole('button', { name: 'Salvar' }).click()
    await expect(dialog).toHaveCount(0)
    expect(await named(request, name, day)).toHaveLength(1)
  })

  test(`${path}: an equal one typed after seeing the first on the list is a second one`, async ({ page, request }, testInfo) => {
    const category = path === 'transactions' ? (await createCategory(request, uniqueName(testInfo, 'Cat igual'))).name : undefined
    const name = uniqueName(testInfo, 'Igual')
    // On top of its list, so the first one is seen there.
    const date = path === 'transactions' ? '2098-01-03' : '2001-01-05'
    let first = true
    await page.route(new RegExp(`/v1/${path}$`), async (route) => {
      if (route.request().method() !== 'POST' || !first) return route.fallback()
      first = false
      await route.fetch()
      await page.context().setOffline(true)
      await route.abort()
    })
    await page.goto(screen)
    const dialog = page.getByRole('dialog')
    await page.getByRole('button', { name: button }).click()
    await saveForm(page, { name, date, amount: '100,00', category })
    await expect(dialog.getByText(NO_ANSWER)).toBeVisible()
    await page.keyboard.press('Escape')
    await page.context().setOffline(false)
    await expect(page.getByRole('button', { name: `Editar ${name}`, exact: true })).toHaveCount(1)
    await page.getByRole('button', { name: button }).click()
    await saveForm(page, { name, date, amount: '100,00', category })
    await expect(dialog).toHaveCount(0)
    const saved = await named(request, name, date)
    expect(saved).toHaveLength(2)
  })

  test(`${path}: typed again while the filter hides the first one, it is not duplicated`, async ({ page, request }, testInfo) => {
    const category = path === 'transactions' ? (await createCategory(request, uniqueName(testInfo, 'Cat filtro'))).name : undefined
    const name = uniqueName(testInfo, 'Filtro')
    const date = path === 'transactions' ? '2030-04-16' : '2001-02-16'
    let first = true
    await page.route(new RegExp(`/v1/${path}$`), async (route) => {
      if (route.request().method() !== 'POST' || !first) return route.fallback()
      first = false
      await route.fetch()
      await page.context().setOffline(true)
      await route.abort()
    })
    await page.goto(screen)
    await page.getByRole('button', { name: path === 'transactions' ? 'Despesas' : 'Concluídos', exact: true }).click()
    const dialog = page.getByRole('dialog')
    await page.getByRole('button', { name: button }).click()
    await saveForm(page, { name, date, amount: '100,00', category })
    await expect(dialog.getByText(NO_ANSWER)).toBeVisible()
    await page.keyboard.press('Escape')
    const reloaded = page.waitForResponse((r) => new RegExp(`/v1/${path}\\?`).test(r.url()) && r.ok())
    await page.context().setOffline(false)
    await reloaded
    await page.getByRole('button', { name: button }).click()
    await saveForm(page, { name, date, amount: '100,00', category })
    await expect(dialog).toHaveCount(0)
    expect(await named(request, name, date)).toHaveLength(1)
  })

  test(`${path}: data corrected after a lost answer changes the record instead of adding one`, async ({ page, request }, testInfo) => {
    const category = path === 'transactions' ? (await createCategory(request, uniqueName(testInfo, 'Cat corrige'))).name : undefined
    const name = uniqueName(testInfo, 'Corrigido')
    const date = path === 'transactions' ? '2030-04-17' : '2001-02-17'
    const dropped = new Set<string>()
    // The first POST and the first PUT are applied, but the connection goes down before the answer.
    await page.route(new RegExp(`/v1/${path}(/[^/?]+)?$`), async (route) => {
      const method = route.request().method()
      if (!['POST', 'PUT'].includes(method) || dropped.has(method)) return route.fallback()
      dropped.add(method)
      await route.fetch()
      await page.context().setOffline(true)
      await route.abort()
    })
    await page.goto(screen)
    await page.getByRole('button', { name: button }).click()
    const dialog = page.getByRole('dialog')
    const amounts = async () => (await named(request, name, date)).map((r) => r.amount)
    await saveForm(page, { name, date, amount: '100,00', category })
    await expect(dialog.getByText(NO_ANSWER)).toBeVisible()
    expect(await amounts()).toEqual([100])

    await page.context().setOffline(false)
    await saveForm(page, { name, amount: '120,00' })
    await expect(dialog.getByText(NO_ANSWER)).toBeVisible()
    expect(await amounts()).toEqual([120])

    await page.context().setOffline(false)
    await saveForm(page, { name, amount: '130,00' })
    await expect(dialog).toHaveCount(0)
    expect(await amounts()).toEqual([130])
  })

  test(`${path}: a correction is kept when the repeated save was refused`, async ({ page, request }, testInfo) => {
    const category = path === 'transactions' ? (await createCategory(request, uniqueName(testInfo, 'Cat recusado'))).name : undefined
    const name = uniqueName(testInfo, 'Recusado')
    const date = path === 'transactions' ? '2030-04-21' : '2001-02-21'
    let posts = 0
    // The first POST is applied without an answer, and its repetition hits the request limit.
    await page.route(new RegExp(`/v1/${path}$`), async (route) => {
      if (route.request().method() !== 'POST' || ++posts > 2) return route.fallback()
      if (posts === 2) return route.fulfill({ status: 429, json: { message: 'Limite de teste' } })
      await route.fetch()
      await route.abort()
    })
    await page.goto(screen)
    await page.getByRole('button', { name: button }).click()
    const dialog = page.getByRole('dialog')
    await saveForm(page, { name, date, amount: '100,00', category })
    await expect(dialog.getByText('Limite de teste')).toBeVisible()
    await saveForm(page, { name, amount: '120,00' })
    await expect(dialog).toHaveCount(0)
    expect((await named(request, name, date)).map((r) => r.amount)).toEqual([120])
  })

  test(`${path}: a lost save is still recognized after another record is saved`, async ({ page, request }, testInfo) => {
    const category = path === 'transactions' ? (await createCategory(request, uniqueName(testInfo, 'Cat intervalo'))).name : undefined
    const name = uniqueName(testInfo, 'Intervalo')
    const date = path === 'transactions' ? '2030-04-22' : '2001-02-22'
    let first = true
    await page.route(new RegExp(`/v1/${path}$`), async (route) => {
      if (route.request().method() !== 'POST' || !first) return route.fallback()
      first = false
      await route.fetch()
      await page.context().setOffline(true)
      await route.abort()
    })
    await page.goto(screen)
    // Hides the records, so the person cannot tell what was saved.
    await page.getByRole('button', { name: path === 'transactions' ? 'Despesas' : 'Concluídos', exact: true }).click()
    const dialog = page.getByRole('dialog')
    const open = () => page.getByRole('button', { name: button }).click()
    await open()
    await saveForm(page, { name, date, amount: '100,00', category })
    await expect(dialog.getByText(NO_ANSWER)).toBeVisible()
    await page.keyboard.press('Escape')
    await page.context().setOffline(false)
    for (const amount of ['50,00', '100,00']) {
      await open()
      await saveForm(page, { name, date, amount, category })
      await expect(dialog).toHaveCount(0)
    }
    expect((await named(request, name, date)).map((r) => r.amount).sort((a, b) => a - b)).toEqual([50, 100])
  })

  test(`${path}: a record edited after its answer was lost is not changed back`, async ({ page, request }, testInfo) => {
    const category = path === 'transactions' ? (await createCategory(request, uniqueName(testInfo, 'Cat editado'))).name : undefined
    const name = uniqueName(testInfo, 'Editado')
    const date = path === 'transactions' ? '2030-04-23' : '2001-02-23'
    let first = true
    await page.route(new RegExp(`/v1/${path}$`), async (route) => {
      if (route.request().method() !== 'POST' || !first) return route.fallback()
      first = false
      await route.fetch()
      await page.context().setOffline(true)
      await route.abort()
    })
    await page.goto(screen)
    await page.getByRole('button', { name: path === 'transactions' ? 'Despesas' : 'Concluídos', exact: true }).click()
    const dialog = page.getByRole('dialog')
    await page.getByRole('button', { name: button }).click()
    await saveForm(page, { name, date, amount: '100,00', category })
    await expect(dialog.getByText(NO_ANSWER)).toBeVisible()
    await page.keyboard.press('Escape')
    await page.context().setOffline(false)

    const [{ id }] = await named(request, name, date)
    const url = `${E2E_API_URL}/v1/${path}/${id}`
    const current = (await (await request.get(url, { headers: AUTH })).json()).data
    expect((await request.put(url, { headers: AUTH, data: { ...current, amount: 120 } })).ok()).toBeTruthy()

    await page.getByRole('button', { name: button }).click()
    await saveForm(page, { name, date, amount: '100,00', category })
    await expect(dialog).toHaveCount(0)
    expect((await named(request, name, date)).map((r) => r.amount).sort((a, b) => a - b)).toEqual([100, 120])
  })

  test(`${path}: a form reopened after a lost answer still changes the record it saved`, async ({ page, request }, testInfo) => {
    const category = path === 'transactions' ? (await createCategory(request, uniqueName(testInfo, 'Cat reabre'))).name : undefined
    const name = uniqueName(testInfo, 'Reaberto')
    const date = path === 'transactions' ? '2030-04-19' : '2001-02-19'
    const dropped = new Set<string>()
    // The first POST is applied and the first PUT never arrives. Neither gets an answer.
    await page.route(new RegExp(`/v1/${path}(/[^/?]+)?$`), async (route) => {
      const method = route.request().method()
      if (!['POST', 'PUT'].includes(method) || dropped.has(method)) return route.fallback()
      dropped.add(method)
      if (method === 'POST') {
        await route.fetch()
        await page.context().setOffline(true)
      }
      await route.abort()
    })
    await page.goto(screen)
    // Hides the record, so the person cannot tell it was saved.
    await page.getByRole('button', { name: path === 'transactions' ? 'Despesas' : 'Concluídos', exact: true }).click()
    const dialog = page.getByRole('dialog')
    const open = () => page.getByRole('button', { name: button }).click()
    const amounts = async () => (await named(request, name, date)).map((r) => r.amount)
    await open()
    await saveForm(page, { name, date, amount: '100,00', category })
    await expect(dialog.getByText(NO_ANSWER)).toBeVisible()
    await page.keyboard.press('Escape')

    await open()
    await saveForm(page, { name, date, amount: '100,00', category })
    await expect(dialog.getByText(NO_ANSWER)).toBeVisible()
    await page.context().setOffline(false)
    await saveForm(page, { name, amount: '120,00' })
    await expect(dialog.getByText(NO_ANSWER)).toBeVisible()
    expect(await amounts()).toEqual([100])
    await page.keyboard.press('Escape')

    await open()
    await saveForm(page, { name, date, amount: '120,00', category })
    await expect(dialog).toHaveCount(0)
    expect(await amounts()).toEqual([120])
  })

  test(`${path}: data corrected after a save that never arrived is created once`, async ({ page, request }, testInfo) => {
    const category = path === 'transactions' ? (await createCategory(request, uniqueName(testInfo, 'Cat chega'))).name : undefined
    const name = uniqueName(testInfo, 'Não chegou')
    const date = path === 'transactions' ? '2030-04-18' : '2001-02-18'
    let blocked = true
    await page.route(new RegExp(`/v1/${path}$`), (route) =>
      route.request().method() === 'POST' && blocked ? route.abort() : route.fallback())
    await page.goto(screen)
    await page.getByRole('button', { name: button }).click()
    const dialog = page.getByRole('dialog')
    await saveForm(page, { name, date, amount: '100,00', category })
    await expect(dialog.getByText(NO_ANSWER)).toBeVisible()
    blocked = false
    await saveForm(page, { name, amount: '120,00' })
    await expect(dialog).toHaveCount(0)
    expect((await named(request, name, date)).map((r) => r.amount)).toEqual([120])
  })

  test(`${path}: an edit whose answer is lost is recognized, and one that never arrived is not`, async ({ page, request }, testInfo) => {
    const name = uniqueName(testInfo, 'Edição')
    const data =
      path === 'transactions'
        ? { name, amount: 100, type: 1, date: '2098-01-01T00:00:00Z', categoryId: (await createCategory(request, uniqueName(testInfo, 'Cat edição'))).id }
        : service(name, '2001-01-03')
    const { id } = await createViaApi(request, path, data)
    const savedName = async () => (await (await request.get(`${E2E_API_URL}/v1/${path}/${id}`, { headers: AUTH })).json()).data.name
    let reachesApi = true
    await page.route(`**/v1/${path}/${id}`, async (route) => {
      if (route.request().method() !== 'PUT') return route.fallback()
      if (reachesApi) await route.fetch()
      await route.abort()
    })
    await page.goto(screen)
    const dialog = page.getByRole('dialog')
    await page.getByRole('button', { name: `Editar ${name}`, exact: true }).click()
    await saveForm(page, { name: `${name} B` })
    await expect(dialog).toHaveCount(0)
    expect(await savedName()).toBe(`${name} B`)

    reachesApi = false
    await page.getByRole('button', { name: `Editar ${name} B`, exact: true }).click()
    await saveForm(page, { name: `${name} C` })
    await expect(dialog.getByText(NO_ANSWER)).toBeVisible()
    expect(await savedName()).toBe(`${name} B`)
  })
}

test('a transaction deleted elsewhere before its correction is created again', async ({ page, request }, testInfo) => {
  const category = await createCategory(request, uniqueName(testInfo, 'Cat sumiu'))
  const name = uniqueName(testInfo, 'Sumiu')
  const day = '2030-04-20'
  const dropped = new Set<string>()
  await page.route(/\/v1\/transactions(\/[^/?]+)?$/, async (route) => {
    const method = route.request().method()
    if (!['POST', 'PUT'].includes(method) || dropped.has(method)) return route.fallback()
    dropped.add(method)
    if (method === 'POST') {
      await route.fetch()
      await page.context().setOffline(true)
    }
    await route.abort()
  })
  await page.goto('/transacoes')
  await page.getByRole('button', { name: '+ Nova transação' }).click()
  const dialog = page.getByRole('dialog')
  await saveForm(page, { name, date: day, amount: '100,00', category: category.name })
  await expect(dialog.getByText(NO_ANSWER)).toBeVisible()
  await page.context().setOffline(false)
  await saveForm(page, { name, amount: '120,00' })
  await expect(dialog.getByText(NO_ANSWER)).toBeVisible()
  const [{ id }] = await transactionsNamed(request, name, day)
  await request.delete(`${E2E_API_URL}/v1/transactions/${id}`, { headers: AUTH })

  await dialog.getByRole('button', { name: 'Salvar' }).click()
  await expect(dialog.getByText('Este registro foi excluído. Salve de novo para criar outro.')).toBeVisible()
  await dialog.getByRole('button', { name: 'Salvar' }).click()
  await expect(dialog).toHaveCount(0)
  expect((await transactionsNamed(request, name, day)).map((t) => t.amount)).toEqual([120])
})

test('a service saved behind a gateway error closes the form', async ({ page, request }, testInfo) => {
  const name = uniqueName(testInfo, 'Gateway')
  let first = true
  await page.route(/\/v1\/services$/, async (route) => {
    if (route.request().method() !== 'POST' || !first) return route.fallback()
    first = false
    await route.fetch()
    await route.fulfill({ status: 502, body: 'Bad Gateway' })
  })
  await page.goto('/servicos')
  await page.getByRole('button', { name: '+ Novo serviço' }).click()
  await saveForm(page, { name, date: '2001-02-15', amount: '100,00' })
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(await servicesNamed(request, name, '2001-02-15')).toHaveLength(1)
})

test('a transaction already deleted elsewhere leaves the list', async ({ page, request }, testInfo) => {
  const category = await createCategory(request, uniqueName(testInfo, 'Cat 404'))
  const name = uniqueName(testInfo, 'Já excluída')
  const { id } = await createViaApi(request, 'transactions', { name, amount: 1, type: 1, date: '2098-01-02T00:00:00Z', categoryId: category.id })
  await page.goto('/transacoes')
  const remove = page.getByRole('button', { name: `Excluir ${name}` })
  await expect(remove).toBeVisible()
  await request.delete(`${E2E_API_URL}/v1/transactions/${id}`, { headers: AUTH })
  await remove.click()
  await answerConfirm(page, 'Excluir')
  await expect(remove).toHaveCount(0)
})

test('a service concluded without an answer leaves the scheduled list', async ({ page, request }, testInfo) => {
  const name = uniqueName(testInfo, 'Concluído mudo')
  const { id } = await createViaApi(request, 'services', service(name, '2001-01-04'))
  await page.route(`**/v1/services/${id}/complete`, async (route) => {
    await route.fetch()
    await route.abort()
  })
  await page.goto('/servicos')
  await page.getByRole('button', { name: `Concluir ${name}`, exact: true }).click()
  await expect(page.getByText(NO_ANSWER)).toBeVisible()
  await expect(page.getByTestId(`service-${id}`)).toHaveCount(0)
})

test('a service changed elsewhere leaves the list after the refusal', async ({ page, request }, testInfo) => {
  const name = uniqueName(testInfo, 'Outra aba')
  const { id } = await createViaApi(request, 'services', service(name, '2001-01-01'))
  await page.goto('/servicos')
  await expect(page.getByTestId(`service-${id}`)).toBeVisible()
  await request.post(`${E2E_API_URL}/v1/services/${id}/cancel`, { headers: AUTH })
  await page.getByRole('button', { name: `Concluir ${name}`, exact: true }).click()
  await expect(page.getByText('Só é possível concluir um serviço agendado')).toBeVisible()
  await expect(page.getByTestId(`service-${id}`)).toHaveCount(0)
})

test('a refused removal shows the reason given by the API', async ({ page, request }, testInfo) => {
  const category = await createCategory(request, uniqueName(testInfo, 'Cat recusa'))
  const name = uniqueName(testInfo, 'Recusada')
  await createViaApi(request, 'transactions', { name, amount: 1, type: 1, date: '2097-12-31T00:00:00Z', categoryId: category.id })
  await page.route(/\/v1\/transactions\/[^/?]+$/, (route) =>
    route.request().method() === 'DELETE' ? route.fulfill({ status: 429, json: { message: 'Motivo de teste' } }) : route.fallback())
  await page.goto('/transacoes')
  await page.getByRole('button', { name: `Excluir ${name}` }).click()
  await answerConfirm(page, 'Excluir')
  await expect(page.getByText('Motivo de teste')).toBeVisible()
})

test('Enter in a field saves the transaction and the service', async ({ page, request }, testInfo) => {
  const category = await createCategory(request, uniqueName(testInfo, 'Cat enter'))
  const dialog = page.getByRole('dialog')
  await page.goto('/transacoes')
  await page.getByRole('button', { name: '+ Nova transação' }).click()
  await dialog.getByLabel('Valor').fill('10,00')
  await dialog.getByLabel('Categoria').selectOption({ label: category.name })
  await dialog.getByLabel('Descrição').fill(uniqueName(testInfo, 'Enter'))
  await dialog.getByLabel('Descrição').press('Enter')
  await expect(page.getByText('Transação criada com sucesso!')).toBeVisible()
  await expect(dialog).toHaveCount(0)

  await page.goto('/servicos')
  await page.getByRole('button', { name: '+ Novo serviço' }).click()
  const name = uniqueName(testInfo, 'Enter')
  await dialog.getByLabel('Nome').fill(name)
  await dialog.getByLabel('Data').fill('2001-02-12')
  // In the notes, Enter is a new line.
  await dialog.getByLabel('Anotações').fill('linha 1')
  await dialog.getByLabel('Anotações').press('Enter')
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole('alert')).toBeEmpty()
  await dialog.getByLabel('Valor', { exact: true }).fill('100,00')
  await dialog.getByLabel('Valor', { exact: true }).press('Enter')
  await expect(page.getByText('Serviço criado com sucesso!')).toBeVisible()
  expect(await servicesNamed(request, name, '2001-02-12')).toHaveLength(1)
})

test('saving a service hidden by the filters says why it is not on the list', async ({ page, request }, testInfo) => {
  const name = uniqueName(testInfo, 'Filtrado')
  await page.goto('/servicos')
  await page.getByRole('button', { name: 'Concluídos', exact: true }).click()
  await page.getByRole('button', { name: '+ Novo serviço' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Nome').fill(name)
  await dialog.getByLabel('Data').fill('2001-02-13')
  await dialog.getByLabel('Valor', { exact: true }).fill('100,00')
  await dialog.getByRole('button', { name: 'Salvar' }).click()
  await expect(page.getByText('Serviço criado com sucesso! Ele não aparece na lista por causa dos filtros.')).toBeVisible()
  expect(await servicesNamed(request, name, '2001-02-13')).toHaveLength(1)
})

test('a long link in the notes does not push the buttons of a service off the screen', async ({ page, request }, testInfo) => {
  const name = uniqueName(testInfo, 'Link')
  await createViaApi(request, 'services', service(name, '2001-01-02', { notes: `https://mapas.exemplo.com/${'lugar+longo'.repeat(20)}` }))
  await page.goto('/servicos')
  const button = page.getByRole('button', { name: `Cancelar ${name}`, exact: true })
  await expect(button).toBeVisible()
  const box = (await button.boundingBox())!
  expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width)
})

/** Serves a made-up user, so these tests never disturb the guest that permissions.spec.ts manages. */
async function mockGuest(page: Page, testInfo: TestInfo) {
  const guest = { id: '00000000-0000-0000-0000-0000000000aa', name: `Rápido ${testInfo.project.name}`, email: 'r@e2e.test', permissions: [] as string[], createdAt: '2026-01-01T00:00:00.000Z' }
  const other = { ...guest, id: '00000000-0000-0000-0000-0000000000bb', name: `Vizinho ${testInfo.project.name}`, email: 'v@e2e.test' }
  const state = { saved: guest, other, holdList: null as Promise<void> | null, listRequests: 0, changes: 0 }
  await page.route(/\/v1\/users(\?.*)?$/, async (route) => {
    state.listRequests++
    const json = { data: { items: [state.saved, state.other], nextCursor: null }, metadata: {} }
    await state.holdList
    await route.fulfill({ json }).catch(() => {}) // the page may have given up on it
  })
  await page.route('**/permissions', async (route) => {
    if (route.request().method() !== 'PUT') return route.fallback()
    state.changes++
    const key = route.request().url().includes(other.id) ? 'other' : 'saved'
    const { permissions } = route.request().postDataJSON() as { permissions: string[] }
    await new Promise((resolve) => setTimeout(resolve, 300))
    state[key] = { ...state[key], permissions }
    await route.fulfill({ json: { data: state[key], metadata: {} } })
  })
  await page.goto('/usuarios')
  const sw = (label: string, user = guest) => page.getByRole('switch', { name: `${label} para ${user.name}` })
  return { state, sw, row: page.getByRole('listitem').filter({ hasText: guest.name }) }
}

test('two permission changes in a row are both saved', async ({ page }, testInfo) => {
  const { state, sw, row } = await mockGuest(page, testInfo)
  await sw('Básico').click()
  await sw('Serviços').click()
  await expect(row).toHaveAttribute('aria-busy', 'false')
  await expect(sw('Serviços')).toBeChecked()
  await expect(sw('Básico')).toBeChecked()
  expect([...state.saved.permissions].sort()).toEqual(['basic', 'services'])
})

test('pressing the same permission twice leaves it as it was', async ({ page }, testInfo) => {
  const { state, sw, row } = await mockGuest(page, testInfo)
  await sw('Básico').click()
  await sw('Básico').click()
  await expect(row).toHaveAttribute('aria-busy', 'false')
  await expect(sw('Básico')).not.toBeChecked()
  expect(state.saved.permissions).toEqual([])
})

test('a user list requested before a permission change does not undo it', async ({ page }, testInfo) => {
  const { state, sw, row } = await mockGuest(page, testInfo)
  await expect(sw('Básico')).not.toBeChecked()
  let release = () => {}
  state.holdList = new Promise((resolve) => (release = resolve))
  const before = state.listRequests
  // The list is asked for again after a change; this answer is held and knows only that change.
  await sw('Básico').click()
  await expect.poll(() => state.listRequests).toBeGreaterThan(before)
  await sw('Serviços').click()
  await sw('Básico', state.other).click()
  await sw('Básico').click()
  // It arrives while the other person's change is being saved, before the last one starts.
  await expect.poll(() => state.changes, { intervals: [20] }).toBe(3)
  release()
  await expect.poll(() => state.changes).toBe(4)
  await expect(row).toHaveAttribute('aria-busy', 'false')
  await expect(sw('Serviços')).toBeChecked()
  await expect(sw('Básico')).not.toBeChecked()
  expect(state.saved.permissions).toEqual(['services'])
})

test('removing a category is confirmed with a message', async ({ page, request }, testInfo) => {
  const category = await createCategory(request, uniqueName(testInfo, 'Cat aviso'))
  await page.goto('/categorias')
  await page.getByRole('button', { name: `Excluir ${category.name}` }).click()
  await answerConfirm(page, 'Excluir')
  await expect(page.getByText('Categoria removida com sucesso!')).toBeVisible()
})
