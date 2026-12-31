import { createCategoryViaApi, E2E_API_URL, expect, test, uniqueName } from './fixtures'

const AUTH = { Authorization: 'Bearer e2e' }

test('a custom period filters the list and the metrics', async ({ page, request }, testInfo) => {
  const march = uniqueName(testInfo, 'Março')
  const april = uniqueName(testInfo, 'Abril')
  for (const [name, date] of [[march, '2031-03-10'], [april, '2031-04-10']]) {
    const res = await request.post(`${E2E_API_URL}/v1/services`, {
      headers: AUTH,
      data: { name, date, amount: 100, receivedAmount: 0, expenses: 0 },
    })
    expect(res.ok()).toBeTruthy()
  }

  await page.goto('/servicos')
  await page.getByRole('button', { name: 'Todos', exact: true }).click()

  const summary = page.waitForRequest((r) => r.url().includes('/v1/services/summary') && r.url().includes('from=2031-03-01') && r.url().includes('to=2031-03-31'))
  await page.getByLabel('Período').selectOption({ label: 'Personalizado' })
  await page.getByLabel('De', { exact: true }).fill('2031-03-01')
  await page.getByLabel('Até', { exact: true }).fill('2031-03-31')
  await summary

  await expect(page.getByText(march, { exact: true })).toBeVisible()
  await expect(page.getByText(april, { exact: true })).toHaveCount(0)
})

test('"Este mês" sends the local month to the API', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 10, 14, 23, 30))
  await page.goto('/servicos')
  const list = page.waitForRequest((r) => /\/v1\/services\?/.test(r.url()) && r.url().includes('from=2026-11-01') && r.url().includes('to=2026-11-30'))
  const summary = page.waitForRequest((r) => r.url().includes('/v1/services/summary') && r.url().includes('from=2026-11-01') && r.url().includes('to=2026-11-30'))
  await page.getByLabel('Período').selectOption({ label: 'Este mês' })
  await Promise.all([list, summary])
})

test('a reversed custom period is not applied and says why', async ({ page }) => {
  await page.goto('/servicos')
  await page.getByLabel('Período').selectOption({ label: 'Personalizado' })
  await page.getByLabel('De', { exact: true }).fill('2031-05-10')
  await page.getByLabel('Até', { exact: true }).fill('2031-05-01')
  await expect(page.getByText('A data inicial precisa ser antes da final.')).toBeVisible()
})

test('"Esta semana" sends Monday to Sunday of the local week', async ({ page }) => {
  // Saturday 14/11/2026 → week of Monday 09/11 to Sunday 15/11.
  await page.clock.setFixedTime(new Date(2026, 10, 14, 23, 30))
  await page.goto('/servicos')
  const summary = page.waitForRequest((r) => r.url().includes('/v1/services/summary') && r.url().includes('from=2026-11-09') && r.url().includes('to=2026-11-15'))
  await page.getByLabel('Período').selectOption({ label: 'Esta semana' })
  await summary
})

test.describe('Transações', () => {
  test('a custom period includes its first and last day and combines with the type', async ({ page, request }, testInfo) => {
    const category = await createCategoryViaApi(request, uniqueName(testInfo, 'Cat período'))
    const name = uniqueName(testInfo, 'Tx')
    // Same instants the form saves: midnight UTC of the chosen day.
    for (const [label, date, type] of [
      ['véspera', '2031-02-28', 1], ['primeiro', '2031-03-01', 1], ['último', '2031-03-31', 0], ['seguinte', '2031-04-01', 0],
    ] as const) {
      const res = await request.post(`${E2E_API_URL}/v1/transactions`, {
        headers: AUTH,
        data: { name: `${name} ${label}`, date: `${date}T00:00:00.000Z`, amount: 10, type, categoryId: category.id },
      })
      expect(res.ok()).toBeTruthy()
    }
    const row = (label: string) => page.getByText(`${name} ${label}`, { exact: true })

    await page.goto('/transacoes')
    await page.getByLabel('Período').selectOption({ label: 'Personalizado' })
    await page.getByLabel('De', { exact: true }).fill('2031-03-01')
    await page.getByLabel('Até', { exact: true }).fill('2031-03-31')
    await expect(row('primeiro')).toBeVisible()
    await expect(row('último')).toBeVisible()
    await expect(row('véspera')).toHaveCount(0)
    await expect(row('seguinte')).toHaveCount(0)

    await page.getByRole('button', { name: 'Despesas', exact: true }).click()
    await expect(row('último')).toHaveCount(0)
    await expect(row('primeiro')).toBeVisible()

    // A reversed period says why and keeps the list as it was.
    await page.getByLabel('Até', { exact: true }).fill('2031-02-01')
    await expect(page.getByText('A data inicial precisa ser antes da final.')).toBeVisible()
    await expect(row('primeiro')).toBeVisible()
  })

  test('"Este mês" sends the same limits as the Dashboard month', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-11-30T23:30:00-03:00'))
    const limits = (url: string) => {
      const q = new URL(url).searchParams
      return [q.get('from'), q.get('to')]
    }
    const summary = page.waitForRequest((r) => r.url().includes('/v1/transactions/summary'))
    await page.goto('/')
    const month = limits((await summary).url())
    expect(month).toEqual(['2026-11-01T00:00:00.000Z', '2026-12-01T00:00:00.000Z'])

    await page.goto('/transacoes')
    const list = page.waitForRequest((r) => /\/v1\/transactions\?.*from=/.test(r.url()))
    await page.getByLabel('Período').selectOption({ label: 'Este mês' })
    expect(limits((await list).url())).toEqual(month)
  })

  test('a list that fails to load is not shown as empty', async ({ page }) => {
    await page.route(/\/v1\/transactions(\?|$)/, (route) => route.fulfill({ status: 500, json: { message: 'x' } }))
    await page.goto('/transacoes')
    await expect(page.getByText('Não foi possível carregar as transações.', { exact: false })).toBeVisible({ timeout: 15_000 })
    await expect(page.getByText(/^Nenhuma transação/)).toHaveCount(0)
  })

  test('a date is applied only once its year is complete', async ({ page, isMobile }) => {
    test.skip(isMobile, 'typed with a keyboard')
    await page.goto('/transacoes')
    await page.getByLabel('Período').selectOption({ label: 'Personalizado' })
    await page.getByLabel('Até', { exact: true }).fill('2031-12-31')
    await expect(page.getByRole('button', { name: '+ Nova transação' })).toBeVisible()
    await page.waitForLoadState('networkidle')

    const asked: (string | null)[] = []
    page.on('request', (r) => { if (/\/v1\/transactions\?/.test(r.url())) asked.push(new URL(r.url()).searchParams.get('from')) })
    await page.getByLabel('De', { exact: true }).focus()
    // Same digits for day and month: the order of the field follows the browser's language.
    await page.keyboard.type('11112026', { delay: 120 })
    await expect(page.getByLabel('De', { exact: true })).toHaveValue('2026-11-11')
    await page.waitForLoadState('networkidle')
    expect(asked).toEqual(['2026-11-11T00:00:00.000Z'])

    // A two-digit year is explained, but only after leaving the field.
    await page.getByLabel('De', { exact: true }).fill('0026-11-11')
    await expect(page.getByText('Digite o ano com 4 dígitos.')).toHaveCount(0)
    await page.getByLabel('De', { exact: true }).blur()
    await expect(page.getByText('Digite o ano com 4 dígitos.')).toBeVisible()
  })

  test('"Este mês" follows the calendar on a page left open', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-11-30T23:58:00-03:00') })
    await page.goto('/transacoes')
    await page.getByLabel('Período').selectOption({ label: 'Este mês' })
    await expect(page.getByText('01/11/2026 a 30/11/2026')).toBeVisible()
    const december = page.waitForRequest((r) => r.url().includes('/v1/transactions?') && r.url().includes('from=2026-12-01'))
    await page.clock.runFor('05:00')
    await december
    await expect(page.getByText('01/12/2026 a 31/12/2026')).toBeVisible()
  })

  test('saving outside the period says why it is not on the list', async ({ page, request }, testInfo) => {
    const category = await createCategoryViaApi(request, uniqueName(testInfo, 'Cat fora'))
    const name = uniqueName(testInfo, 'Fora')
    await page.goto('/transacoes')
    await page.getByLabel('Período').selectOption({ label: 'Personalizado' })
    // Only one end: everything up to that day.
    await page.getByLabel('Até', { exact: true }).fill('2016-06-30')
    await page.getByRole('button', { name: '+ Nova transação' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Descrição').fill(name)
    await dialog.getByLabel('Valor').fill('10,00')
    await dialog.getByLabel('Data').fill('2016-07-01')
    await dialog.getByLabel('Categoria').selectOption({ label: category.name })
    await dialog.getByRole('button', { name: 'Salvar' }).click()
    await expect(page.getByText('Ela não aparece na lista por causa dos filtros.', { exact: false })).toBeVisible()
    await expect(page.getByText(name, { exact: true })).toHaveCount(0)
    await page.getByLabel('Até', { exact: true }).fill('2016-07-01')
    await expect(page.getByText(name, { exact: true })).toBeVisible()
  })
})
