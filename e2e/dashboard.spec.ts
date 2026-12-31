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

test('the month title opens the months of a year, to jump without the arrows', async ({ page }, testInfo) => {
  await page.clock.setFixedTime(new Date(2026, 10, 14, 12, 0))
  await page.goto('/')
  const title = page.getByRole('button', { name: 'Novembro de 2026' })
  const panel = page.getByRole('group', { name: 'Escolher mês e ano' })
  await expect(title).toHaveAttribute('aria-expanded', 'false')
  await title.click()
  await expect(panel.getByRole('button', { name: 'novembro de 2026', pressed: true })).toBeVisible()
  await expect(panel.getByRole('button', { pressed: true })).toHaveCount(1)
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/mes-${testInfo.project.name}.png` })

  await panel.getByRole('button', { name: 'Ano anterior' }).click()
  await panel.getByRole('button', { name: 'Ano anterior' }).click()
  await expect(panel.getByRole('button', { pressed: true })).toHaveCount(0)
  // Nothing changes until a month is chosen.
  await expect(title).toBeVisible()
  const summary = page.waitForRequest((r) => r.url().includes('/v1/transactions/summary?'))
  await panel.getByRole('button', { name: 'março de 2024' }).click()
  expect(new URL((await summary).url()).searchParams.get('from')).toBe('2024-03-01T00:00:00.000Z')
  await expect(panel).toHaveCount(0)
  const march = page.getByRole('button', { name: 'Março de 2024' })
  await expect(march).toBeFocused()

  // The arrows go on from there, and the panel opens at the month in use.
  await page.getByRole('button', { name: 'Mês anterior' }).click()
  await page.getByRole('button', { name: 'Fevereiro de 2024' }).click()
  await expect(panel.getByRole('button', { name: 'fevereiro de 2024', pressed: true })).toBeVisible()
  await panel.getByRole('button', { name: 'Ir para o mês atual' }).click()
  await expect(title).toBeVisible()
})

test('the months close without choosing: Esc, a press outside, Tab and the title itself', async ({ page }) => {
  await page.goto('/')
  const title = page.getByTitle('Escolher mês e ano')
  const panel = page.getByRole('group', { name: 'Escolher mês e ano' })
  const before = await title.textContent()
  const ways = {
    escape: async () => { await page.keyboard.press('Escape'); await expect(title).toBeFocused() },
    outside: () => page.getByRole('heading', { name: 'Dashboard' }).click(),
    title: () => title.click(),
    tab: async () => {
      await panel.getByRole('button', { name: 'Ir para o mês atual' }).focus()
      await page.keyboard.press('Tab')
    },
  }
  for (const [way, close] of Object.entries(ways)) {
    await title.click()
    await expect(panel, way).toBeVisible()
    await close()
    await expect(panel, way).toHaveCount(0)
    await expect(title).toHaveText(before!)
  }
})

test('the whole month panel can be reached on a phone held sideways', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile', 'only phones have the bottom bar')
  // Without the summary the page is short, and the panel is what makes it scroll.
  await page.route('**/v1/transactions**', (route) => route.fulfill({ status: 500, json: { message: 'Erro interno' } }))
  await page.setViewportSize({ width: 812, height: 375 })
  await page.goto('/')
  await expect(page.getByRole('alert')).toBeVisible()
  await page.getByTitle('Escolher mês e ano').click()
  const button = page.getByRole('button', { name: 'Ir para o mês atual' })
  await page.mouse.wheel(0, 2000)
  await button.scrollIntoViewIfNeeded()
  const covered = () => button.evaluate((el) => {
    window.scrollTo(0, document.documentElement.scrollHeight)
    const { left, width, bottom } = el.getBoundingClientRect()
    return !el.contains(document.elementFromPoint(left + width / 2, bottom - 4))
  })
  await expect.poll(covered).toBe(false)
})

test('the month title already has its new name when it gets the focus back', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 10, 14, 12, 0))
  await page.goto('/')
  const title = page.getByTitle('Escolher mês e ano')
  await title.click()
  await title.evaluate((el) => el.addEventListener('focus', () => { el.dataset.focusedAs = el.textContent ?? '' }))
  await page.getByRole('button', { name: 'maio de 2026' }).click()
  await expect(title).toHaveAttribute('data-focused-as', 'Maio de 2026')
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

test('each category of the donut has its own color, the same as in the legend', async ({ page }, testInfo) => {
  const names = ['Cartão', 'Financiamento', 'Moradia', 'Pix', 'Impostos', 'Transporte', 'Alimentação', 'Saúde', 'Compras', 'Mercado', 'Lazer', 'Viagem', 'Pets', 'Outros']
  const expenseByCategory = names.map((categoryName, i) => ({ categoryId: `c${i}`, categoryName, total: 1500 - i * 100 }))
  const expense = expenseByCategory.reduce((sum, { total }) => sum + total, 0)
  await page.route('**/v1/transactions/summary?**', (route) =>
    route.fulfill({
      json: {
        data: { income: 0, expense, balance: -expense, expenseByCategory, expenseByDay: [{ day: '2026-11-14', total: expense }], incomeByDay: [] },
        metadata: { requestId: 'x', timestamp: '' },
      },
    }),
  )
  await page.goto('/')
  const segments = page.locator('svg path[data-donut-segment]')
  await expect(segments).toHaveCount(names.length)
  const colorsOf = async () => {
    const ring = await segments.evaluateAll((paths) => paths.map((el) => getComputedStyle(el).fill))
    const legend = await Promise.all(names.map((name) =>
      page.getByTitle(name, { exact: true }).evaluate((el) => getComputedStyle(el.previousElementSibling!).backgroundColor)))
    expect(legend).toEqual(ring)
    return ring
  }

  const dark = await colorsOf()
  expect(new Set(dark.slice(0, 12)).size).toBe(12)
  // From the 13th on there is no other color to tell apart: neutral, never one already in use.
  expect(dark[12]).toBe(dark[13])
  expect(dark.slice(0, 12)).not.toContain(dark[12])
  if (process.env.SHOTS) await page.locator('svg:has(path[data-donut-segment])').locator('xpath=../../../..').screenshot({ path: `${process.env.SHOTS}/donut-${testInfo.project.name}-dark.png` })

  await page.getByRole('button', { name: 'Ativar tema claro' }).click()
  await expect.poll(async () => (await colorsOf())[0]).not.toBe(dark[0])
  expect(new Set((await colorsOf()).slice(0, 12)).size).toBe(12)
  if (process.env.SHOTS) await page.locator('svg:has(path[data-donut-segment])').locator('xpath=../../../..').screenshot({ path: `${process.env.SHOTS}/donut-${testInfo.project.name}-light.png` })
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
  await expect(page.locator('svg').getByText(`01/${mm}`, { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Mês anterior' }).click()
  await expect(page.getByText(name, { exact: true })).toHaveCount(0)
})

test('a failed summary shows an error instead of zeros, and can be retried', async ({ page }) => {
  let fail = true
  await page.route('**/v1/transactions/summary?**', (route) =>
    fail
      ? route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: 'Erro interno' }) })
      : route.fulfill({
          json: {
            data: {
              income: 200, expense: 100, balance: 100,
              expenseByCategory: [{ categoryId: 'c1', categoryName: 'Única', total: 100 }],
              expenseByDay: [{ day: '2026-11-14', total: 100 }],
            },
            metadata: { requestId: 'x', timestamp: '' },
          },
        }),
  )
  await page.goto('/')
  await expect(page.getByText('Não foi possível carregar o resumo do mês. Verifique sua conexão.')).toBeVisible()
  await expect(page.getByText('—', { exact: true })).toHaveCount(3)
  await expect(page.getByText('Despesas por Categoria')).toHaveCount(0)

  fail = false
  await page.getByRole('button', { name: 'Tentar de novo' }).click()
  await expect(page.getByText('Não foi possível carregar o resumo do mês. Verifique sua conexão.')).toHaveCount(0)
  await expect(page.getByText('Despesas por Categoria')).toBeVisible()
  await expect(page.getByText('50% das receitas gastas')).toBeVisible()
})

test('after creating a transaction, the menu works under the toast and the dashboard explains its charts', async ({ page, request }, testInfo) => {
  const category = await createCategoryViaApi(request, uniqueName(testInfo, 'Cat toast'))
  // A month no other spec uses, one per project: mobile and desktop share the same user.
  const month = testInfo.project.name === 'mobile' ? 3 : 7
  await page.clock.setFixedTime(new Date(2032, month, 15, 12, 0))
  const link = (name: string) => page.getByRole('link', { name, exact: true }).filter({ visible: true })
  const create = async (type: string) => {
    await page.getByRole('button', { name: '+ Nova transação' }).click()
    await page.getByLabel('Descrição').fill(uniqueName(testInfo, type))
    await page.getByLabel('Valor').fill('50,00')
    await page.getByLabel('Tipo').selectOption({ label: type })
    await page.getByLabel('Categoria').selectOption({ label: category.name })
    await page.getByRole('button', { name: 'Salvar' }).click()
    await expect(page.getByText('Transação criada com sucesso!').first()).toBeVisible()
    // Shorter than the toast: waiting for it to leave would hide the problem.
    await link('Dashboard').click({ timeout: 1500 })
  }

  await page.goto('/transacoes')
  await create('Receita')
  await expect(page.getByText(/^Sem despesas em /)).toBeVisible()
  await expect(page.locator('[data-bar=income]').first()).toBeVisible()

  await link('Transações').click()
  await create('Despesa')
  await expect(page.getByText('Despesas por Categoria')).toBeVisible()
  await expect(page.getByText(/^Sem despesas em /)).toHaveCount(0)
  // Both bars of the day. Their values are always on top on touch screens, and by the pointer with a mouse.
  await expect(page.locator('[data-bar=expense]').first()).toBeVisible()
  const values = page.locator('svg [data-value]')
  if (testInfo.project.use.hasTouch) {
    await expect(values.filter({ hasText: '50,00' })).toHaveCount(2)
    return
  }
  await expect(values).toHaveCount(0)
  const box = (await page.locator('[data-hit]').first().boundingBox())!
  const mouse = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  await page.mouse.move(mouse.x, mouse.y)
  const tooltip = page.locator('[data-tooltip]')
  await expect(tooltip.getByText('R$ 50,00')).toHaveCount(2)
  const tip = (await tooltip.boundingBox())!
  expect(tip.x - mouse.x).toBeGreaterThan(0)
  expect(tip.x - mouse.x).toBeLessThan(20)
  // Beside the bars, still in the column of that day: nothing to show.
  await page.mouse.move(box.x - 40, mouse.y)
  await expect(tooltip).toHaveCount(0)
})

test('the spent share is exact and the last date of a full month is not cut', async ({ page }) => {
  const days = Array.from({ length: 31 }, (_, i) => ({ day: `2026-12-${String(i + 1).padStart(2, '0')}`, total: 1 }))
  await page.route('**/v1/transactions/summary?**', (route) =>
    route.fulfill({
      json: {
        // 29 / 100 * 100 is 28.999… in floating point.
        data: { income: 100, expense: 29, balance: 71, expenseByCategory: [{ categoryId: 'c1', categoryName: 'Única', total: 29 }], expenseByDay: days, incomeByDay: days },
        metadata: { requestId: 'x', timestamp: '' },
      },
    }),
  )
  for (const width of [375, 768, 1366]) {
    await page.setViewportSize({ width, height: 800 })
    await page.goto('/')
    await expect(page.getByText('29% das receitas gastas')).toBeVisible()
    const cut = await page.locator('svg:has([data-day])').evaluate((svg) => {
      const edge = svg.getBoundingClientRect().right
      return Array.from(svg.querySelectorAll('text')).filter((t) => t.getBoundingClientRect().right > edge).map((t) => t.textContent)
    })
    expect(cut, `dates cut at ${width}px`).toEqual([])
  }
})

test('huge totals stay on one line', async ({ page }, testInfo) => {
  const big = 9_999_999_999_999.99
  await page.route('**/v1/transactions/summary?**', (route) =>
    route.fulfill({
      json: {
        data: {
          income: big, expense: 1_234_567_890.12, balance: -big,
          expenseByCategory: [{ categoryId: 'a', categoryName: 'Imóveis', total: 1_234_567_890.12 }],
          expenseByDay: [{ day: '2026-12-10', total: 1_234_567_890.12 }], incomeByDay: [{ day: '2026-12-10', total: big }],
        },
        metadata: { requestId: 'x', timestamp: '' },
      },
    }),
  )
  for (const width of [360, 768, 1024, 1366]) {
    await page.setViewportSize({ width, height: 800 })
    await page.goto('/')
    const values = page.getByRole('main').getByText(/^-?R\$\s[\d.]+,\d{2}$/).filter({ visible: true })
    await expect(page.getByTitle('Imóveis')).toBeVisible()
    const broken = await values.evaluateAll((els) => els.filter((el) => el instanceof HTMLElement && !el.closest('table'))
      .filter((el) => el.getBoundingClientRect().height > parseFloat(getComputedStyle(el).fontSize) * 1.7 || el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display === 'block')
      .map((el) => el.textContent))
    expect(broken, `amounts broken at ${width}px`).toEqual([])
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/huge-${testInfo.project.name}-${width}.png` })
  }
})
