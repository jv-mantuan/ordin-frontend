import { createCategoryViaApi, expect, test, uniqueName } from './fixtures'

test('dashboard loads its data from the API', async ({ page }) => {
  const transactions = page.waitForResponse((r) => r.url().includes('/v1/transactions/summary?') && r.request().method() === 'GET')
  await page.goto('/')

  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()
  expect((await transactions).status()).toBe(200)
  await expect(page.getByText('Erro inesperado')).toHaveCount(0)
})

test('navigation reaches the other pages (sidebar on desktop, bottom bar on mobile)', async ({ page }) => {
  await page.goto('/')

  await page.getByRole('link', { name: 'Transações' }).filter({ visible: true }).click()
  await expect(page).toHaveURL(/\/transacoes$/)
  await expect(page.getByRole('heading', { name: 'Transações' })).toBeVisible()

  await page.getByRole('link', { name: 'Categorias' }).filter({ visible: true }).click()
  await expect(page).toHaveURL(/\/categorias$/)
  await expect(page.getByRole('heading', { name: 'Categorias' })).toBeVisible()
})

test('the month title reads "Novembro de 2026" on one line', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 10, 14, 12, 0))
  await page.goto('/')
  const title = page.getByText('Novembro de 2026', { exact: true })
  await expect(title).toBeVisible()
  const box = (await title.boundingBox())!
  const lineHeight = await title.evaluate((el) => parseFloat(getComputedStyle(el).lineHeight) || parseFloat(getComputedStyle(el).fontSize) * 1.5)
  expect(box.height).toBeLessThan(lineHeight * 1.5)

  await page.getByRole('button', { name: 'Mês anterior' }).click()
  await expect(page.getByText('Outubro de 2026', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Próximo mês' }).click()
  await expect(title).toBeVisible()
})

test('the donut is drawn when all expenses are in one category', async ({ page }) => {
  await page.route('**/v1/transactions/summary?**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: {
          income: 0,
          expense: 100,
          balance: -100,
          expenseByCategory: [{ categoryId: '11111111-1111-1111-1111-111111111111', categoryName: 'Única', total: 100 }],
          expenseByDay: [{ day: '2026-11-14', total: 100 }],
        },
        metadata: { requestId: 'x', timestamp: '' },
      }),
    }),
  )
  await page.goto('/')
  const ring = page.locator('svg path[data-donut-segment]').first()
  await expect(ring).toBeVisible()
  const box = (await ring.boundingBox())!
  expect(box.width).toBeGreaterThan(60)
})

test('a transaction on the 1st counts in its own month and day', async ({ page, request }, testInfo) => {
  const category = await createCategoryViaApi(request, uniqueName(testInfo, 'Cat dia 1'))
  const name = uniqueName(testInfo, 'Dia primeiro')
  // A month no other spec uses, one per project: mobile and desktop share the same user.
  const month = testInfo.project.name === 'mobile' ? 2 : 5
  await page.clock.setFixedTime(new Date(2031, month, 15, 12, 0))
  const mm = String(month + 1).padStart(2, '0')

  await page.goto('/transacoes')
  await page.getByRole('button', { name: '+ Nova transação' }).click()
  await page.getByLabel('Descrição').fill(name)
  await page.getByLabel('Valor').fill('77,31')
  await page.getByLabel('Tipo').selectOption({ label: 'Despesa' })
  await page.getByLabel('Data').fill(`2031-${mm}-01`)
  await page.getByLabel('Categoria').selectOption({ label: category.name })
  await page.getByRole('button', { name: 'Salvar' }).click()
  await expect(page.getByText('Transação criada com sucesso!')).toBeVisible()

  await page.goto('/')
  await expect(page.getByText(name, { exact: true })).toBeVisible()
  await expect(page.locator('svg').getByText(new RegExp(`^(01/${mm}|${mm}/01)/2031$`))).toBeVisible()
  await page.getByRole('button', { name: 'Mês anterior' }).click()
  await expect(page.getByText(name, { exact: true })).toHaveCount(0)
})

test('a failed summary shows an error instead of zeros, and can be retried', async ({ page }) => {
  let fail = true
  await page.route('**/v1/transactions/summary?**', (route) =>
    fail
      ? route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: 'Erro interno' }) })
      : route.fallback(),
  )
  await page.goto('/')
  await expect(page.getByText('Não foi possível carregar o resumo do mês. Verifique sua conexão.')).toBeVisible()
  await expect(page.getByText('—', { exact: true })).toHaveCount(3)
  await expect(page.getByText('Nenhum gasto contabilizado', { exact: false })).toHaveCount(0)

  fail = false
  await page.getByRole('button', { name: 'Tentar de novo' }).click()
  await expect(page.getByText('Não foi possível carregar o resumo do mês. Verifique sua conexão.')).toHaveCount(0)
  await expect(page.getByText('Despesas por Categoria')).toBeVisible()
})
