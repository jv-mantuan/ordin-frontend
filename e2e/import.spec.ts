import { readFileSync } from 'node:fs'
import type { Page, Route, TestInfo } from '@playwright/test'
import { createCategoryViaApi, E2E_API_URL, expect, test, uniqueName } from './fixtures'

const HEADER = 'Descrição;Valor;Tipo;Data;Hora;Categoria'
const IMPORT_URL = '**/v1/transactions/import'
const LOST = 'A conexão caiu e não sabemos se a importação terminou. Tente de novo: nada será duplicado.'

/** Chooses a CSV with these lines (the header is added), like the person does. */
async function choose(page: Page, lines: string[], name = 'gastos.csv') {
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Importar planilha' }).click()
  await (await chooser).setFiles({ name, mimeType: 'text/csv', buffer: Buffer.from([HEADER, ...lines].join('\n')) })
}
const line = (name: string, category: string, o: { amount?: string; date?: string; time?: string } = {}) =>
  [name, o.amount ?? '50,00', 'Despesa', o.date ?? '31/12/2026', o.time ?? '14:30', category].join(';')

interface Body { dryRun: boolean; rows: { line: number }[] }
const envelope = (data: unknown) => ({ json: { data, metadata: { requestId: 'x', timestamp: '' } } })
/** Answers the import route by hand. */
const mockImport = (page: Page, answer: (body: Body, route: Route) => unknown) =>
  page.route(IMPORT_URL, async (route) => {
    const result = answer(route.request().postDataJSON() as Body, route)
    if (result instanceof Promise) await result
    else await route.fulfill(envelope(result))
  })
const created = new Set<string>()
const names = (testInfo: TestInfo) => {
  const category = uniqueName(testInfo, 'Cat imp')
  created.add(category.toLowerCase())
  return { name: uniqueName(testInfo, 'Imp'), category }
}

test.beforeEach(async ({ page }) => {
  await page.goto('/transacoes')
})

/** These rows are the newest of the shared user: left there, they would push other tests' rows off the first page. */
test.afterEach(async ({ request }) => {
  const headers = { Authorization: 'Bearer e2e' }
  const { data } = await (await request.get(`${E2E_API_URL}/v1/categories`, { headers })).json()
  const mine = (data as { id: string; name: string }[]).filter(({ name }) => created.has(name.toLowerCase()))
  for (const { id } of mine) await request.delete(`${E2E_API_URL}/v1/categories/${id}`, { headers })
  created.clear()
})

test('shows a preview, then imports the transactions and their category', async ({ page }, testInfo) => {
  const { name, category } = names(testInfo)
  const saves: Body[] = []
  page.on('request', (r) => {
    if (r.url().endsWith('/import') && r.method() === 'POST' && !(r.postDataJSON() as Body).dryRun) saves.push(r.postDataJSON() as Body)
  })
  await choose(page, [line(`${name} A`, category), line(`${name} B`, category, { time: '15:00' })])
  const dialog = page.getByRole('dialog', { name: 'Importar planilha: gastos.csv' })
  await expect(dialog.getByText('2 transações serão importadas')).toBeVisible()
  await expect(dialog.getByText(`1 categoria nova: ${category}`)).toBeVisible()

  // Nothing is saved until the person confirms.
  await dialog.getByRole('button', { name: 'Cancelar' }).click()
  await expect(dialog).toHaveCount(0)
  expect(saves).toHaveLength(0)

  await choose(page, [line(`${name} A`, category), line(`${name} B`, category, { time: '15:00' })])
  // Both presses land before React can redraw the button as disabled.
  await dialog.getByRole('button', { name: 'Importar 2' }).evaluate((el: HTMLButtonElement) => { el.click(); el.click() })
  await expect(page.getByText('2 transações importadas.')).toBeVisible()
  await expect(dialog).toHaveCount(0)
  expect(saves).toHaveLength(1)
  await expect(page.getByText(`${name} A`, { exact: true })).toBeVisible()
  await expect(page.getByText(`${name} B`, { exact: true })).toBeVisible()
  // The new category is offered right away in the form.
  await page.getByRole('button', { name: '+ Nova transação' }).click()
  await expect(page.getByRole('option', { name: category })).toHaveCount(1)
})

test.describe('equal rows', () => {
  const REPEATED = 'Há registros repetidos na planilha'
  const cases = [
    { choice: 'Enviar as 3 separadamente', button: 'Importar 3', amounts: 3, value: /50,00/ },
    { choice: /Somar em uma só, de R\$\s150,00/, button: 'Importar 1', amounts: 1, value: /150,00/ },
    { choice: /Manter só uma, de R\$\s50,00/, button: 'Importar 1', amounts: 1, value: /\s50,00/ },
  ]
  for (const [i, { choice, button, amounts, value }] of cases.entries()) {
    test(`ask what to do: choice ${i + 1}`, async ({ page }, testInfo) => {
      const { name, category } = names(testInfo)
      const lines = [line(name, category), line(name, category), line(name, category)]
      await choose(page, lines)
      const question = page.getByRole('dialog', { name: REPEATED })
      const group = question.getByRole('group', { name })
      await expect(group).toContainText('Despesa')
      await expect(group).toContainText('31/12/2026 14:30')
      await expect(group).toContainText('linhas 2, 3 e 4')
      await expect(question.getByRole('radio', { checked: true })).toHaveCount(0)
      await expect(question.getByRole('button', { name: 'Continuar' })).toBeDisabled()
      await question.getByRole('radio', { name: choice }).check()
      await question.getByRole('button', { name: 'Continuar' }).click()
      await page.getByRole('button', { name: button, exact: true }).click()
      await expect(page.getByRole('dialog')).toHaveCount(0)
      await expect(page.getByText(name, { exact: true })).toHaveCount(amounts)
      await expect(page.locator('tr, div').filter({ hasText: name }).filter({ hasText: value }).last()).toBeVisible()

      // The same file again.
      await choose(page, lines)
      if (i < 2) {
        await expect(page.getByRole('dialog', { name: /^Importar planilha/ }).getByText('3 já existem e serão ignoradas')).toBeVisible()
      } else {
        await question.getByRole('radio', { name: choice }).check()
        await question.getByRole('button', { name: 'Continuar' }).click()
        await expect(page.getByText('1 já existe e será ignorada')).toBeVisible()
      }
      await expect(page.getByText('Nada a importar.')).toBeVisible()
      await expect(page.getByRole('dialog').getByRole('button', { name: 'Importar', exact: true })).toBeDisabled()
    })
  }

  test('one answer can be applied to every group', async ({ page }, testInfo) => {
    const { name, category } = names(testInfo)
    await choose(page, [line(`${name} A`, category), line(`${name} A`, category), line(`${name} B`, category), line(`${name} B`, category)])
    const question = page.getByRole('dialog', { name: REPEATED })
    const apply = question.getByRole('button', { name: 'Aplicar a mesma escolha a todos' })
    await expect(apply).toBeDisabled()
    await question.getByRole('group', { name: `${name} A` }).getByRole('radio', { name: /^Manter só uma/ }).check()
    await apply.click()
    await expect(question.getByRole('group', { name: `${name} B` }).getByRole('radio', { name: /^Manter só uma/ })).toBeChecked()
    await question.getByRole('button', { name: 'Continuar' }).click()
    await expect(page.getByText('2 transações serão importadas')).toBeVisible()
  })

  test('the latest answer is the one applied to every group', async ({ page }, testInfo) => {
    const { name, category } = names(testInfo)
    await choose(page, ['A', 'A', 'B', 'B'].map((suffix) => line(`${name} ${suffix}`, category)))
    const question = page.getByRole('dialog', { name: REPEATED })
    const [a, b] = ['A', 'B'].map((suffix) => question.getByRole('group', { name: `${name} ${suffix}` }))
    await a.getByRole('radio', { name: /separadamente$/ }).check()
    await b.getByRole('radio', { name: /^Somar/ }).check()
    await question.getByRole('button', { name: 'Aplicar a mesma escolha a todos' }).click()
    await expect(a.getByRole('radio', { name: /^Somar/ })).toBeChecked()
    await expect(b.getByRole('radio', { name: /^Somar/ })).toBeChecked()
  })

  test('cannot be summed when some are already in the app', async ({ page }, testInfo) => {
    const { name, category } = names(testInfo)
    await choose(page, [line(`${name} A`, category)])
    await page.getByRole('button', { name: 'Importar 1' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)

    await choose(page, ['A', 'A', 'A', 'B', 'B'].map((suffix) => line(`${name} ${suffix}`, category)))
    const question = page.getByRole('dialog', { name: REPEATED })
    const [a, b] = ['A', 'B'].map((suffix) => question.getByRole('group', { name: `${name} ${suffix}` }))
    await expect(a.getByRole('radio', { name: 'Somar em uma só (1 já existe no app)' })).toBeDisabled()
    // Applying a sum to all leaves that group without an answer.
    await b.getByRole('radio', { name: /^Somar/ }).check()
    await question.getByRole('button', { name: 'Aplicar a mesma escolha a todos' }).click()
    await expect(a.getByRole('radio', { checked: true })).toHaveCount(0)
    await expect(question.getByRole('button', { name: 'Continuar' })).toBeDisabled()
    await a.getByRole('radio', { name: /separadamente$/ }).check()
    await question.getByRole('button', { name: 'Continuar' }).click()
    // Two of A and the sum of B.
    await expect(page.getByText('3 transações serão importadas')).toBeVisible()
  })

  test('a double press on Continuar neither imports nor closes the dialog', async ({ page }) => {
    const saves: Body[] = []
    await mockImport(page, (body) => {
      if (!body.dryRun) saves.push(body)
      return { imported: body.rows.length, newCategories: [], skipped: [] }
    })
    await choose(page, [line('A', 'Casa'), line('A', 'Casa')])
    const question = page.getByRole('dialog', { name: REPEATED })
    await question.getByRole('radio', { name: /separadamente$/ }).check()
    const box = (await question.getByRole('button', { name: 'Continuar' }).boundingBox())!
    // The same point twice: on phones it becomes the import button, on wide screens it is left outside the dialog.
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2, { clickCount: 2, delay: 20 })
    await page.waitForTimeout(150)
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
    await expect(page.getByText('2 transações serão importadas')).toBeVisible()
    expect(saves).toHaveLength(0)
    await page.getByRole('button', { name: 'Importar 2' }).click()
    await expect(page.getByText('2 transações importadas.')).toBeVisible()
    expect(saves).toHaveLength(1)
  })

  test('keep the keyboard focus in the dialog and give it back at the end', async ({ page }, testInfo) => {
    const { name, category } = names(testInfo)
    await choose(page, [line(name, category), line(name, category)])
    const question = page.getByRole('dialog', { name: REPEATED })
    await expect(question.getByRole('button', { name: 'Cancelar' })).toBeFocused()
    await question.getByRole('radio', { name: /separadamente$/ }).check()
    await question.getByRole('button', { name: 'Continuar' }).click()
    await expect(page.getByText('2 transações serão importadas')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Cancelar' })).toBeFocused()
    await page.getByRole('button', { name: 'Importar 2' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Importar planilha' })).toBeFocused()
  })
})

test('lists the problems found here and by the API together, by row', async ({ page }) => {
  await mockImport(page, ({ rows }) => ({
    imported: rows.length - 1, newCategories: [], skipped: [{ line: 2, reason: 'invalid', message: 'Data inválida.' }],
  }))
  await choose(page, [line('A', 'Casa'), line('B', 'Casa', { amount: '' }), line('C', 'Casa')])
  await expect(page.getByText('2 linhas com erro')).toBeVisible()
  await expect(page.getByRole('dialog').getByRole('listitem').filter({ hasText: 'Linha' })).toHaveText(['Linha 2: Data inválida', 'Linha 3: Valor vazio'])
  await expect(page.getByRole('button', { name: 'Importar 1' })).toBeEnabled()
})

test('a file without any valid row is explained without calling the API', async ({ page }) => {
  let calls = 0
  await mockImport(page, () => { calls++; return { imported: 0, newCategories: [], skipped: [] } })
  await choose(page, [line('A', 'Casa', { amount: 'abc' })])
  await expect(page.getByText('Linha 2: Valor inválido')).toBeVisible()
  await expect(page.getByText('Nada a importar.')).toBeVisible()
  expect(calls).toBe(0)
})

test('a file that is not the template is refused', async ({ page }) => {
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Importar planilha' }).click()
  await (await chooser).setFiles({ name: 'extrato.csv', mimeType: 'text/csv', buffer: Buffer.from('a;b\n1;2') })
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('alert')).toContainText('Faltam colunas na planilha: Descrição, Valor, Tipo, Data, Categoria.')
  await expect(dialog.getByRole('button')).toHaveText(['Fechar'])
  await dialog.getByRole('button', { name: 'Fechar' }).click()
  await expect(dialog).toHaveCount(0)
})

test('saves the accepted rows and the known ones, not those left out', async ({ page }) => {
  const bodies: Body[] = []
  await mockImport(page, (body) => {
    bodies.push(body)
    return body.dryRun
      ? {
          imported: 1,
          newCategories: [],
          skipped: [
            { line: 3, reason: 'duplicate', message: 'Já existe no app.' },
            { line: 4, reason: 'limit', message: 'Fora do limite de 500 transações por importação.' },
            { line: 5, reason: 'category_limit', message: 'Você atingiu o limite de 200 categorias.' },
            { line: 6, reason: 'invalid', message: 'Data inválida.' },
          ],
        }
      : { imported: 1, newCategories: [], skipped: [{ line: 3, reason: 'duplicate', message: 'Já existe no app.' }] }
  })
  await choose(page, ['A', 'B', 'C', 'D', 'E'].map((name) => line(name, 'Casa')))
  await expect(page.getByText('1 já existe e será ignorada')).toBeVisible()
  await expect(page.getByText('1 fica de fora: Fora do limite de 500 transações por importação.')).toBeVisible()
  await expect(page.getByText('1 fica de fora: Você atingiu o limite de 200 categorias.')).toBeVisible()
  await page.getByRole('button', { name: 'Importar 1' }).click()
  await expect(page.getByText('1 transação importada.')).toBeVisible()
  expect(bodies.at(-1)?.dryRun).toBe(false)
  expect(bodies.at(-1)?.rows.map((r) => r.line)).toEqual([2, 3])
})

for (const failure of ['no answer', 'bad gateway']) {
  test(`${failure} while saving: trying again sends the same rows`, async ({ page }) => {
    const saves: Body[] = []
    await mockImport(page, (body, route) => {
      if (body.dryRun) return { imported: 1, newCategories: [], skipped: [] }
      saves.push(body)
      if (saves.length === 1) return failure === 'no answer' ? route.abort() : route.fulfill({ status: 502, body: '' })
      return { imported: 0, newCategories: [], skipped: [{ line: 2, reason: 'duplicate', message: 'Já existe no app.' }] }
    })
    await choose(page, [line('A', 'Casa')])
    await page.getByRole('button', { name: 'Importar 1' }).click()
    await expect(page.getByRole('alert').filter({ hasText: LOST })).toBeVisible()
    let reloads = 0
    page.on('request', (r) => { if (r.method() === 'GET' && /\/v1\/transactions(\?|$)/.test(r.url())) reloads++ })
    await page.getByRole('button', { name: 'Tentar de novo' }).click()
    await expect(page.getByText('A importação já tinha sido concluída.')).toBeVisible()
    expect(saves).toHaveLength(2)
    expect(saves[1]).toEqual(saves[0])
    await expect.poll(() => reloads).toBeGreaterThan(0)
  })
}

test('a refusal of the API is explained and keeps the preview', async ({ page }) => {
  await mockImport(page, (body, route) =>
    body.dryRun ? { imported: 1, newCategories: [], skipped: [] } : route.fulfill({ status: 429, json: { message: 'Muitas requisições' } }))
  await choose(page, [line('A', 'Casa')])
  await page.getByRole('button', { name: 'Importar 1' }).click()
  await expect(page.getByRole('dialog').getByRole('alert')).toHaveText('Muitas requisições')
  await expect(page.getByText('1 transação será importada')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Importar 1' })).toBeEnabled()
})

test('a preview that fails is explained', async ({ page }) => {
  await mockImport(page, (_, route) => route.abort())
  await choose(page, [line('A', 'Casa')])
  await expect(page.getByRole('dialog').getByRole('alert')).toHaveText('Não foi possível conferir a planilha. Verifique sua conexão e tente de novo.')
})

test('a result different from the preview stays on screen', async ({ page }) => {
  await mockImport(page, ({ dryRun }) => dryRun
    ? { imported: 2, newCategories: [], skipped: [] }
    : { imported: 1, newCategories: [], skipped: [{ line: 3, reason: 'limit', message: 'Limite diário de novos registros atingido (500).' }] })
  await choose(page, [line('A', 'Casa'), line('B', 'Casa')])
  await page.getByRole('button', { name: 'Importar 2' }).click()
  const dialog = page.getByRole('dialog', { name: 'Importação concluída' })
  await expect(dialog.getByText('1 transação importada')).toBeVisible()
  await expect(dialog.getByText('1 ficou de fora: Limite diário de novos registros atingido (500).')).toBeVisible()
  await expect(dialog.getByRole('button')).toHaveText(['Fechar'])
})

test('the dialog does not close while saving', async ({ page }) => {
  let release = () => {}
  await mockImport(page, (body, route) => body.dryRun
    ? { imported: 1, newCategories: [], skipped: [] }
    : new Promise<void>((resolve) => { release = resolve }).then(() => route.fulfill(envelope({ imported: 1, newCategories: [], skipped: [] }))))
  await choose(page, [line('A', 'Casa')])
  await page.getByRole('button', { name: 'Importar 1' }).click()
  await expect(page.getByRole('button', { name: 'Importando…' })).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Cancelar' })).toBeDisabled()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toBeVisible()
  release()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('an existing category is reused whatever the letter case', async ({ page, request }, testInfo) => {
  const { name } = names(testInfo)
  const category = await createCategoryViaApi(request, uniqueName(testInfo, 'Mercado'))
  created.add(category.name.toLowerCase())
  await choose(page, [line(name, category.name.toUpperCase())])
  await expect(page.getByText('1 transação será importada')).toBeVisible()
  await expect(page.getByText(/categoria nova/)).toHaveCount(0)
})

test('downloads the template', async ({ page }) => {
  const download = page.waitForEvent('download')
  await page.getByRole('link', { name: 'Baixar modelo' }).click()
  const file = await download
  expect(file.suggestedFilename()).toBe('modelo-transacoes.xlsx')
  expect(readFileSync(await file.path()).equals(readFileSync('public/modelo-transacoes.xlsx'))).toBe(true)
})

test('the same file can be chosen again after a correction', async ({ page }) => {
  await mockImport(page, ({ rows }) => ({ imported: rows.length, newCategories: [], skipped: [] }))
  // A real path: the browser only fires "change" for another file, or after the field was cleared.
  for (let i = 0; i < 2; i++) {
    const chooser = page.waitForEvent('filechooser')
    await page.getByRole('button', { name: 'Importar planilha' }).click()
    await (await chooser).setFiles('e2e/files/importacao.xlsx')
    const dialog = page.getByRole('dialog', { name: 'Importar planilha: importacao.xlsx' })
    await expect(dialog.getByText('1 transação será importada')).toBeVisible()
    expect(await page.locator('input[type=file]').evaluate((el: HTMLInputElement) => el.value)).toBe('')
    await dialog.getByRole('button', { name: 'Cancelar' }).click()
    await expect(dialog).toHaveCount(0)
  }
})

test('the template link looks like the button beside it', async ({ page }) => {
  const look = (el: Element) => {
    const { fontSize, fontSizeAdjust, fontWeight, height, color } = getComputedStyle(el)
    return { fontSize, fontSizeAdjust, fontWeight, height, color }
  }
  const link = await page.getByRole('link', { name: 'Baixar modelo' }).evaluate(look)
  expect(link).toEqual(await page.getByRole('button', { name: 'Importar planilha' }).evaluate(look))
})
