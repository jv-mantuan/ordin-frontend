import type { Page } from '@playwright/test'
import { E2E_USER, expect, test } from './fixtures'

/**
 * Layout rules of docs/design-system.md, checked on every screen at the sizes the app must support.
 * All data is mocked with deliberately awkward content (long names, big amounts, a full month).
 * SHOTS=<folder> also saves a screenshot of every screen.
 */
const VIEWPORTS = [
  { name: 'phone-360', width: 360, height: 640, touch: true },
  { name: 'phone-375', width: 375, height: 812, touch: true },
  { name: 'phone-landscape', width: 812, height: 375, touch: true },
  { name: 'tablet-768', width: 768, height: 1024, touch: true },
  // TCL TAB A1 (11", 2112x1320) at density 2 and 1.5, minus the browser bars.
  { name: 'tcl-a1-portrait', width: 660, height: 960, touch: true },
  { name: 'tcl-a1-landscape', width: 1056, height: 560, touch: true },
  { name: 'tcl-a1-dense-portrait', width: 880, height: 1300, touch: true },
  { name: 'tcl-a1-dense-landscape', width: 1408, height: 780, touch: true },
  // 1366x768 laptop: about 625px are left under the browser's own bars.
  { name: 'laptop-1366', width: 1366, height: 625, touch: false },
  { name: 'laptop-1366-wide-menu', width: 1366, height: 625, touch: false, menu: 320 },
  { name: 'small-window', width: 1024, height: 625, touch: false, menu: 320 },
]

const SCREENS = [
  { path: '/', title: 'Dashboard' },
  { path: '/transacoes', title: 'Transações', create: '+ Nova transação' },
  { path: '/servicos', title: 'Serviços', create: '+ Novo serviço' },
  { path: '/categorias', title: 'Categorias', create: '+ Nova categoria' },
  { path: '/usuarios', title: 'Usuários' },
  { path: '/perfil', title: 'Perfil' },
]

const LONG = 'Manutenção preventiva do ar-condicionado do escritório da Avenida Paulista'
const CATEGORY_NAMES = ['Alimentação e supermercado', 'Moradia', 'Transporte', 'Saúde e bem-estar', 'Educação', 'Lazer', 'Assinaturas']

async function mockApi(page: Page) {
  const envelope = (data: unknown) => ({ json: { data, metadata: { requestId: 'x', timestamp: '' } } })
  const categories = CATEGORY_NAMES.map((name, i) => ({ id: `c${i}`, name }))
  const transactions = Array.from({ length: 5 }, (_, i) => ({
    id: `t${i}`, name: i % 2 ? 'Mercado' : LONG, amount: i % 2 ? 87.9 : 123456.78, type: i % 3 ? 1 : 0,
    date: `2026-11-10T${i % 2 ? '00:00' : '14:30'}:00.000Z`, categoryId: `c${i}`, categoryName: CATEGORY_NAMES[i],
  }))
  const services = (['scheduled', 'completed', 'cancelled'] as const).map((status, i) => ({
    id: `s${i}`, name: i ? 'Corte e escova' : LONG, clientName: 'Maria Aparecida dos Santos Oliveira', date: '2026-11-14',
    amount: 123456.78, receivedAmount: 23456.78, expenses: 12345.67, notes: 'Levar material e confirmar o endereço na véspera.',
    status, completedAt: null, createdAt: '2026-11-01T00:00:00.000Z',
  }))
  const me = { id: E2E_USER.id, name: E2E_USER.name, email: E2E_USER.email, permissions: ['master'], createdAt: '2026-01-01T00:00:00.000Z' }
  const users = [me, { ...me, id: 'u2', name: 'Maria Aparecida dos Santos Oliveira', email: 'maria.aparecida.santos.oliveira@exemplo.com.br', permissions: ['basic'] }]

  const keys = [
    { id: 'k1', name: 'Muse do celular', hint: 'a8F2', canWrite: true, canManageUsers: false, expiresAt: '2027-02-12T12:00:00.000Z', lastUsedAt: '2026-11-14T12:00:00.000Z', createdAt: '2026-11-14T10:00:00.000Z' },
    { id: 'k2', name: 'AssistentePessoalDoEscritorioDaAvenidaPaulista2026', hint: 'W_-W', canWrite: true, canManageUsers: true, expiresAt: '2026-10-01T12:00:00.000Z', lastUsedAt: null, createdAt: '2026-09-01T10:00:00.000Z' },
  ]
  const action = { kind: 'edit_transaction', keyName: 'Muse do celular', doneAt: '2026-11-14T02:30:00.000Z', undoneAt: null, canUndo: true }
  const actions = [
    { ...action, id: 'a1', summary: 'Criou a despesa "Mercado" de R$ 55,00 em 14/11/2026' },
    { ...action, id: 'a2', keyName: keys[1].name, summary: `Vai alterar a despesa "${LONG}" de R$ 9.999.999.999.999,00 em 10/11/2026 às 14:30, categoria "${'X'.repeat(80)}": valor: de R$ 9.999.999.999.999,00 para R$ 87,90; nome: de "${LONG}" para "Mercado".` },
    { ...action, id: 'a3', summary: 'Criou a categoria "Viagem"', undoneAt: '2026-11-14T03:00:00.000Z', canUndo: false },
  ]

  await page.route('**/v1/**', (route) => {
    const path = new URL(route.request().url()).pathname
    if (path === '/v1/access-keys') {
      return route.fulfill(envelope(route.request().method() === 'POST' ? { ...keys[0], token: `ordin_${'W'.repeat(43)}` } : keys))
    }
    if (path === '/v1/ai-actions') return route.fulfill(envelope({ items: actions, nextCursor: null }))
    if (path === '/v1/me') return route.fulfill(envelope(me))
    if (path === '/v1/users') return route.fulfill(envelope({ items: users, nextCursor: null }))
    if (path === '/v1/categories') return route.fulfill(envelope(categories))
    if (path === '/v1/transactions/import') {
      const { rows } = route.request().postDataJSON() as { rows: { line: number }[] }
      return route.fulfill(envelope({
        imported: rows.length - 2, newCategories: CATEGORY_NAMES,
        skipped: [
          { line: rows[0].line + 100, reason: 'duplicate', message: 'Já existe no app.' },
          { line: rows[0].line + 101, reason: 'limit', message: 'Fora do limite de 500 transações por importação.' },
        ],
      }))
    }
    if (path === '/v1/transactions') return route.fulfill(envelope({ items: transactions, nextCursor: null }))
    if (path === '/v1/services') return route.fulfill(envelope({ items: services, nextCursor: null }))
    if (path === '/v1/services/summary') {
      return route.fulfill(envelope({ total: 1234567.89, consolidated: 234567.89, receivable: 1000000, expenses: 123456.78, netForecast: 1111111.11, todayScheduled: 3 }))
    }
    if (path === '/v1/transactions/summary') {
      return route.fulfill(envelope({
        income: 1234567.89, expense: 987654.32, balance: 246913.57,
        expenseByCategory: categories.map((c, i) => ({ categoryId: c.id, categoryName: c.name, total: 240000 / (i + 1) })),
        incomeByDay: Array.from({ length: 30 }, (_, i) => ({ day: `2026-11-${String(i + 1).padStart(2, '0')}`, total: 900 + ((i * 6007) % 45000) })),
        expenseByDay: Array.from({ length: 30 }, (_, i) => ({ day: `2026-11-${String(i + 1).padStart(2, '0')}`, total: 500 + ((i * 7919) % 40000) })),
      }))
    }
    return route.fulfill({ status: 404, json: { message: `not mocked: ${path}` } })
  })
}

/** Everything that breaks the layout rules on the current screen, as readable lines. */
function findProblems(page: Page, touch: boolean) {
  return page.evaluate((touch) => {
    const problems: string[] = []
    const name = (el: Element) =>
      `<${el.tagName.toLowerCase()}> "${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 40)}"`

    for (const el of Array.from(document.querySelectorAll<HTMLElement>('body, body *'))) {
      const style = getComputedStyle(el)
      const box = el.getBoundingClientRect()
      if (!box.width || !box.height || style.visibility === 'hidden') continue
      // Clipped or scrolling sideways. An ellipsis is a deliberate, visible cut.
      if (style.overflowX !== 'visible' && !el.hasAttribute('data-scroll-x') && style.textOverflow !== 'ellipsis' && box.width > 1 && el.clientWidth && el.scrollWidth > el.clientWidth + 1) {
        problems.push(`sideways overflow of ${el.scrollWidth - el.clientWidth}px: ${name(el)}`)
      }
      if (style.position !== 'fixed' && el.closest('svg') === null && (box.right > innerWidth + 1 || box.left < -1)) {
        problems.push(`outside the window: ${name(el)}`)
      }
    }
    const headings = Array.from(document.querySelectorAll<HTMLElement>('h1'))
    for (const h of headings) if (h.scrollWidth > h.clientWidth + 1) problems.push(`title cut: ${name(h)}`)
    if (touch) {
      for (const el of Array.from(document.querySelectorAll<HTMLElement>('main button, main a, main select, main input, nav a, aside button, aside a, [role$=dialog] button, [role$=dialog] input'))) {
        // Pressing the text of a radio chooses it too.
        const box = ((el as HTMLInputElement).type === 'radio' && el.closest('label') || el).getBoundingClientRect()
        if (box.height && (box.height < 43.5 || box.width < 43.5)) {
          problems.push(`touch target ${Math.round(box.width)}x${Math.round(box.height)}: ${name(el)}`)
        }
      }
    }
    return [...new Set(problems)]
  }, touch)
}

const shot = async (page: Page, file: string) => {
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${file}.png`, animations: 'disabled' })
}

for (const { name, width, height, touch, menu } of VIEWPORTS) {
  test.describe(name, () => {
    test.use({ viewport: { width, height }, hasTouch: touch, isMobile: touch })

    test.beforeEach(async ({ page }) => {
      await page.clock.setFixedTime(new Date('2026-11-14T12:00:00-03:00'))
      await mockApi(page)
      if (menu) await page.addInitScript((w) => localStorage.setItem('ordin.sidebar.width', String(w)), menu)
    })

    for (const screen of SCREENS) {
      test(`${screen.title} fits`, async ({ page }) => {
        await page.goto(screen.path)
        await expect(page.getByRole('heading', { name: screen.title, exact: true })).toBeVisible()
        await page.waitForLoadState('networkidle')
        await shot(page, `${name}-${screen.title}`)
        expect(await findProblems(page, touch)).toEqual([])

        if (screen.path === '/') {
          await page.getByTitle('Escolher mês e ano').click()
          await expect(page.getByRole('group', { name: 'Escolher mês e ano' })).toBeVisible()
          await shot(page, `${name}-mes`)
          expect(await findProblems(page, touch)).toEqual([])
          await page.keyboard.press('Escape')
          for (const label of ['Receitas', 'Despesas', 'Saldo', 'Receitas e despesas por dia', 'Despesas por Categoria']) {
            await page.getByRole('button', { name: `Sobre ${label}`, exact: true }).click()
            const tip = (await page.getByRole('tooltip').boundingBox())!
            expect(tip.width, 'wide enough to read').toBeGreaterThan(180)
            expect(tip.x).toBeGreaterThanOrEqual(0)
            expect(tip.x + tip.width).toBeLessThanOrEqual(width)
            await shot(page, `${name}-dash-${label}`)
            await page.keyboard.press('Escape')
          }
        }
        if (screen.path === '/servicos') {
          const summary = page.getByRole('region', { name: 'Resumo dos serviços' })
          for (const label of ['Faturamento total', 'Faturamento líquido previsto']) {
            await page.getByRole('button', { name: `Sobre ${label}` }).click()
            const tip = (await page.getByRole('tooltip').boundingBox())!
            const card = (await summary.boundingBox())!
            expect(tip.width).toBeLessThanOrEqual(321)
            expect(tip.x).toBeGreaterThanOrEqual(card.x)
            expect(tip.x + tip.width).toBeLessThanOrEqual(card.x + card.width)
            await shot(page, `${name}-tip-${label.length}`)
            await page.keyboard.press('Escape')
          }
        }
        if (screen.path === '/usuarios') {
          await page.getByRole('switch', { name: /^Master para Maria/ }).click()
          await expect(page.getByRole('alertdialog')).toBeVisible()
          await page.getByRole('alertdialog').evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)))
          await shot(page, `${name}-confirm`)
          await page.getByRole('button', { name: 'Tornar master' }).click({ trial: true })
          expect(await findProblems(page, touch)).toEqual([])
        }
        if (screen.path === '/perfil') {
          const checkDialog = async (title: string, lastButton: string) => {
            const dialog = page.getByRole('dialog', { name: title })
            await expect(dialog).toBeVisible()
            await dialog.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)))
            await shot(page, `${name}-${title}`)
            const box = (await dialog.boundingBox())!
            expect(box.y).toBeGreaterThanOrEqual(0)
            expect(box.y + box.height).toBeLessThanOrEqual(height + 1)
            await dialog.getByRole('button', { name: lastButton }).click({ trial: true })
            expect(await findProblems(page, touch)).toEqual([])
          }
          await expect(page.getByRole('list', { name: 'Últimas ações da IA' }).getByRole('listitem')).toHaveCount(3)
          await page.getByRole('button', { name: 'Desfazer' }).last().scrollIntoViewIfNeeded()
          await shot(page, `${name}-Perfil-ações`)
          await page.getByRole('button', { name: 'Criar token' }).click()
          await checkDialog('Criar token', 'Criar token')
          await page.getByRole('dialog').getByLabel('Nome').fill('Muse do celular')
          await page.getByRole('dialog').getByRole('button', { name: 'Criar token' }).click()
          await checkDialog('Token criado', 'Copiar endereço')
        }
        if (!screen.create) return
        await page.getByRole('button', { name: screen.create }).click()
        const dialog = page.getByRole('dialog')
        await expect(dialog).toBeVisible()
        await dialog.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)))
        await shot(page, `${name}-${screen.title}-form`)
        const box = (await dialog.boundingBox())!
        expect(box.y, 'the top of the form is on screen').toBeGreaterThanOrEqual(0)
        expect(box.y + box.height, 'the bottom of the form is on screen').toBeLessThanOrEqual(height + 1)
        // Reachable by scrolling and not covered by the bottom bar.
        await dialog.getByRole('button', { name: 'Salvar' }).click({ trial: true })
        expect(await findProblems(page, touch)).toEqual([])
      })
    }

    test('importing a spreadsheet fits', async ({ page }) => {
      const row = (amount: string, n = '') => `${LONG} ${n};${amount};Despesa;31/12/2026;14:30;${CATEGORY_NAMES[0]}`
      const csv = [
        'Descrição;Valor;Tipo;Data;Hora;Categoria',
        ...Array.from({ length: 3 }, () => row('123.456,78')), ...Array.from({ length: 2 }, () => row('9.999.999.999.999,00', 'B')),
        ...Array.from({ length: 20 }, () => row('')),
      ].join('\n')
      const checkDialog = async (step: string, button: string) => {
        const dialog = page.getByRole('dialog')
        await expect(dialog.getByRole('button', { name: button })).toBeVisible()
        await dialog.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)))
        await shot(page, `${name}-import-${step}`)
        const box = (await dialog.boundingBox())!
        expect(box.y).toBeGreaterThanOrEqual(0)
        expect(box.y + box.height).toBeLessThanOrEqual(height + 1)
        expect(await findProblems(page, touch)).toEqual([])
      }
      await page.goto('/transacoes')
      await expect(page.getByRole('link', { name: 'Baixar modelo' })).toBeVisible()
      await page.locator('input[type=file]').setInputFiles({ name: `${LONG}.csv`, mimeType: 'text/csv', buffer: Buffer.from(csv) })
      await expect(page.getByRole('radio', { name: /passa do valor máximo/ })).toBeDisabled()
      await checkDialog('repeated', 'Continuar')
      for (const group of await page.getByRole('group', { name: LONG }).all()) await group.getByRole('radio').first().check()
      await page.getByRole('button', { name: 'Continuar' }).click()
      await expect(page.getByText('20 linhas com erro')).toBeVisible()
      await checkDialog('preview', 'Importar 3')
    })
  })
}

test.describe('dashboard totals on a phone', () => {
  test.use({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true })
  for (const [name, income, expense, share] of [['empty', 0, 0, null], ['usual', 8450, 3127.45, '37% das receitas gastas'], ['negative', 950, 12127.45, 'Despesas acima das receitas']] as const) {
    test(`income and expenses share a line, balance below (${name})`, async ({ page }) => {
      await mockApi(page)
      await page.route('**/v1/transactions/summary?**', (route) => route.fulfill({
        json: { data: { income, expense, balance: income - expense, 
          expenseByCategory: expense ? [{ categoryId: 'c0', categoryName: 'Moradia', total: expense * 0.6 }, { categoryId: 'c1', categoryName: 'Lazer', total: expense * 0.4 }] : [],
          incomeByDay: income ? [{ day: '2026-11-05', total: income * 0.8 }, { day: '2026-11-14', total: income * 0.2 }] : [],
          expenseByDay: expense ? [3, 8, 14].map((d) => ({ day: `2026-11-${String(d).padStart(2, '0')}`, total: expense / 3 })) : [],
        }, metadata: { requestId: 'x', timestamp: '' } },
      }))
      if (!expense) await page.route('**/v1/transactions?**', (route) => route.fulfill({ json: { data: { items: [], nextCursor: null }, metadata: { requestId: 'x', timestamp: '' } } }))
      await page.goto('/')
      const main = page.getByRole('main')
      const label = async (text: string) => (await main.getByText(text, { exact: true }).first().boundingBox())!
      await expect(main.getByText(/^-?R\$/).first()).toBeVisible()
      await page.waitForLoadState('networkidle')
      await shot(page, `totals-${name}`)
      expect(Math.abs((await label('Receitas')).y - (await label('Despesas')).y)).toBeLessThan(2)
      await expect(main.getByText(share ?? 'das receitas', { exact: !!share })).toHaveCount(share ? 1 : 0)
      // Two incomes and three expenses, all written above their bars.
      await expect(main.locator('svg [data-value]')).toHaveCount(expense ? 5 : 0)
      // An empty month explains the missing charts.
      await expect(main.getByText(/^Sem lançamentos em /)).toHaveCount(expense ? 0 : 1)
      await expect(main.getByText('Nenhuma transação neste período')).toHaveCount(expense ? 0 : 1)
      await expect(main.getByText('Despesas por Categoria')).toHaveCount(expense ? 1 : 0)
      expect((await label('Saldo')).y).toBeGreaterThan((await label('Receitas')).y + 40)
      expect(await findProblems(page, true)).toEqual([])
    })
  }
})

test.describe('chart on a phone', () => {
  test.use({ viewport: { width: 360, height: 800 }, hasTouch: true, isMobile: true })
  test('a full month on a phone writes every value and scrolls inside the card, latest days first', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-11-14T12:00:00-03:00'))
    await mockApi(page)
    await page.goto('/')
    // 30 days, an income and an expense in each.
    await expect(page.locator('svg [data-value]')).toHaveCount(60)
    await expect(page.getByText('Deslize para ver mais')).toBeVisible()
    // Named and reachable by keyboard.
    const scroller = page.getByRole('group', { name: 'Receitas e despesas por dia' })
    await scroller.focus()
    await expect(scroller).toBeFocused()
    await expect(page.locator('[data-day="2026-11-30"] [data-value]').first()).toBeInViewport()
    await expect(page.locator('[data-day="2026-11-01"] [data-value]').first()).not.toBeInViewport()
    await shot(page, 'chart-full-month-end')
    await page.locator('[data-scroll-x]').evaluate((el) => { el.scrollLeft = 0 })
    await expect(page.locator('[data-day="2026-11-01"] [data-value]').first()).toBeInViewport()
    await shot(page, 'chart-full-month-start')
    // Only the chart scrolls, never the page.
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  })
})

for (const width of [360, 375, 430]) {
  test.describe(`values on a phone (${width})`, () => {
    test.use({ viewport: { width, height: 812 }, hasTouch: true, isMobile: true })
    test('thirteen days still have every value written, without touching each other', async ({ page }) => {
      await mockApi(page)
      const day = (i: number) => `2026-11-${String(i * 2 + 1).padStart(2, '0')}`
      const expenseByDay = Array.from({ length: 13 }, (_, i) => ({ day: day(i), total: 1234.56 + i * 90 }))
      const incomeByDay = [0, 1, 6, 12].map((i) => ({ day: day(i), total: 2345.67 }))
      await page.route('**/v1/transactions/summary?**', (route) => route.fulfill({
        json: { data: { income: 9382.68, expense: 23069.28, balance: -13686.6, incomeByDay, expenseByDay,
          expenseByCategory: [{ categoryId: 'c0', categoryName: 'Moradia', total: 23069.28 }],
        }, metadata: { requestId: 'x', timestamp: '' } },
      }))
      await page.goto('/')
      const values = page.locator('svg [data-value]')
      await expect(values).toHaveCount(17)
      await shot(page, `chart-13-days-${width}`)
      const chart = (await page.locator('svg:has([data-day])').boundingBox())!
      const centers = await values.evaluateAll((els) => els.map((el) => { const b = el.getBoundingClientRect(); return { x: b.x + b.width / 2, top: b.y } }))
      centers.sort((a, b) => a.x - b.x)
      for (const [i, { x, top }] of centers.entries()) {
        expect(top).toBeGreaterThanOrEqual(chart.y - 1)
        // Digits set upright are 8px across.
        if (i) expect(x - centers[i - 1].x).toBeGreaterThanOrEqual(10)
      }
    })
  })
}

test('with a mouse, the values of a day follow the pointer without leaving the window', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 })
  await page.clock.setFixedTime(new Date('2026-11-14T12:00:00-03:00'))
  await mockApi(page)
  await page.goto('/')
  for (const day of ['01', '15', '30']) {
    const bar = page.locator(`[data-hit="2026-11-${day}"]`).first()
    await bar.hover()
    const tooltip = page.locator('[data-tooltip]')
    await expect(tooltip).toContainText(`${day}/11`)
    await shot(page, `chart-hover-${day}`)
    const box = (await tooltip.boundingBox())!
    const card = (await page.locator('div:has(> div > h2:text("Receitas e despesas por dia"))').boundingBox())!
    expect(box.x).toBeGreaterThanOrEqual(card.x)
    expect(box.x + box.width).toBeLessThanOrEqual(card.x + card.width)
    // On the right of the pointer, except where it would leave the chart.
    const x = (await bar.boundingBox())!.x
    if (day === '30') expect(box.x + box.width).toBeLessThan(x + 4)
    else expect(box.x).toBeGreaterThan(x)
  }
})

for (const [width, ring] of [[1366, 184], [1920, 280], [2560, 300]] as const) {
  test(`the category ring uses the room the legend leaves (${width})`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1080 })
    await mockApi(page)
    const names = ['Cartão de crédito', 'Financiamento', 'Transferência entre contas', 'Moradia', 'Pix', 'Impostos', 'Transporte', 'Alimentação', 'Saúde', 'Compras', 'Mercado', 'Investimentos']
    await page.route('**/v1/transactions/summary?**', (route) => route.fulfill({
      json: { data: { income: 0, expense: 7800, balance: -7800,
        expenseByCategory: names.map((categoryName, i) => ({ categoryId: `c${i}`, categoryName, total: 1200 - i * 100 })),
        incomeByDay: [], expenseByDay: [{ day: '2026-11-14', total: 7800 }],
      }, metadata: { requestId: 'x', timestamp: '' } },
    }))
    await page.goto('/')
    const chart = page.locator('svg:has([data-donut-segment])')
    await expect(chart).toBeVisible()
    await shot(page, `ring-${width}`)
    expect((await chart.boundingBox())!.width).toBeGreaterThanOrEqual(ring - 1)
    // Never at the cost of the names, nor moving the legend below. A small laptop already cuts the longest one.
    const legend = page.getByTitle('Transferência entre contas')
    if (width > 1366) expect(await legend.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0)
    expect((await legend.boundingBox())!.x).toBeGreaterThan((await chart.boundingBox())!.x + ring - 1)
  })
}

test('with a mouse, each slice of the category ring says its name, value and share', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 })
  await mockApi(page)
  // The last three are thinner than a pixel or two, and still have to be reachable.
  const items = [['Cartão de crédito', 2500], ['Financiamento', 1400], ['Um nome de categoria bem comprido, daqueles que não cabem em uma linha só', 1000], ['Compras', 26.99], ['Mercado', 12.59], ['Investimentos', 3.63]] as const
  const expense = items.reduce((sum, [, total]) => sum + total, 0)
  await page.route('**/v1/transactions/summary?**', (route) => route.fulfill({
    json: { data: { income: 0, expense, balance: -expense,
      expenseByCategory: items.map(([categoryName, total], i) => ({ categoryId: `c${i}`, categoryName, total })),
      incomeByDay: [], expenseByDay: [{ day: '2026-11-14', total: expense }],
    }, metadata: { requestId: 'x', timestamp: '' } },
  }))
  await page.goto('/')
  const ring = page.locator('svg:has([data-donut-segment])')
  await expect(ring).toBeVisible()
  const box = (await ring.boundingBox())!
  const card = (await page.locator('div:has(> div > h2:text("Despesas por Categoria"))').boundingBox())!
  const tooltip = page.locator('[data-tooltip]')
  /** Middle of the band, at an angle counted clockwise from the top. */
  const pointAt = (degrees: number) => {
    const r = (box.width / 180) * 73
    const angle = ((degrees - 90) * Math.PI) / 180
    return [box.x + box.width / 2 + r * Math.cos(angle), box.y + box.height / 2 + r * Math.sin(angle)] as const
  }
  const seen = new Set<string>()
  // Fine steps over the thin slices at the end, coarse ones over the rest.
  for (const degrees of [60, 200, 320, ...Array.from({ length: 16 }, (_, i) => 356 + i * 0.25)]) {
    await page.mouse.move(...pointAt(degrees))
    await expect(tooltip).toBeVisible()
    const text = (await tooltip.innerText()).replace(/\s+/g, ' ')
    if (!seen.has(text)) await shot(page, `ring-hover-${seen.size}`)
    seen.add(text)
    const tip = (await tooltip.boundingBox())!
    expect(tip.x).toBeGreaterThanOrEqual(card.x)
    expect(tip.x + tip.width).toBeLessThanOrEqual(card.x + card.width)
  }
  expect([...seen]).toEqual([
    'Cartão de crédito R$ 2.500,00 (50,6%)',
    'Financiamento R$ 1.400,00 (28,3%)',
    'Um nome de categoria bem comprido, daqueles que não cabem em uma linha só R$ 1.000,00 (20,2%)',
    'Compras R$ 26,99 (0,5%)',
    'Mercado R$ 12,59 (0,3%)',
    'Investimentos R$ 3,63 (0,1%)',
  ])
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await expect(tooltip).toHaveCount(0)
})

for (const totals of [[4000, 900, 60, 45, 30, 25, 20, 12, 10, 8], [5000, 70, 8, 8, 8], [500, 400, 300, 200, 100]]) {
  test(`the tooltip names the slice under the mouse, not its neighbor (${totals.join(', ')})`, async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 900 })
    await mockApi(page)
    const expense = totals.reduce((sum, total) => sum + total, 0)
    await page.route('**/v1/transactions/summary?**', (route) => route.fulfill({
      json: { data: { income: 0, expense, balance: -expense, incomeByDay: [], expenseByDay: [{ day: '2026-11-14', total: expense }],
        expenseByCategory: totals.map((total, i) => ({ categoryId: `c${i}`, categoryName: `Categoria ${i}`, total })),
      }, metadata: { requestId: 'x', timestamp: '' } },
    }))
    await page.goto('/')
    const ring = page.locator('svg:has([data-donut-segment])')
    await expect(ring).toBeVisible()
    const box = (await ring.boundingBox())!
    let start = 0
    for (const [i, total] of totals.entries()) {
      const size = (total / expense) * 360
      const angle = ((start + size / 2 - 90) * Math.PI) / 180
      start += size
      // Thinner than this, a slice is a line: it only has to be reachable nearby.
      if (size < 1.5) continue
      const r = (box.width / 180) * 73
      await page.mouse.move(box.x + box.width / 2 + r * Math.cos(angle), box.y + box.height / 2 + r * Math.sin(angle))
      await expect(page.locator('[data-tooltip]')).toContainText(`Categoria ${i}`)
    }
  })
}

test.describe('laptop with a mouse and a touch screen', () => {
  test.use({ viewport: { width: 1366, height: 900 }, hasTouch: true })
  test('tapping a day shows its values, tapping elsewhere hides them', async ({ page }) => {
    await mockApi(page)
    // The mouse is the main pointer: the page does not count as a touch screen.
    await page.addInitScript(() => {
      const original = window.matchMedia.bind(window)
      window.matchMedia = (query) => original(query.replaceAll('(pointer: coarse)', '(max-width: 1px)'))
    })
    await page.goto('/')
    await expect(page.locator('svg [data-day]')).toHaveCount(30)
    await expect(page.locator('svg [data-value]')).toHaveCount(0)
    const tooltip = page.locator('[data-tooltip]')
    await page.locator('[data-hit="2026-11-15"]').tap()
    await expect(tooltip).toContainText('15/11')
    await page.getByRole('heading', { name: 'Dashboard', exact: true }).tap()
    await expect(tooltip).toHaveCount(0)
  })
})

test('native controls and the page background follow the theme', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 625 })
  await mockApi(page)
  const root = () => page.evaluate(() => [getComputedStyle(document.documentElement).colorScheme, getComputedStyle(document.body).backgroundColor])
  await page.goto('/')
  expect(await root()).toEqual(['dark', 'rgb(10, 20, 16)'])
  await page.getByRole('button', { name: 'Ativar tema claro' }).click()
  await expect.poll(root).toEqual(['light', 'rgb(238, 244, 240)'])
  for (const { title } of SCREENS.slice(0, 3)) {
    await page.getByRole('link', { name: title, exact: true }).click()
    await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible()
    await page.waitForLoadState('networkidle')
    await shot(page, `light-${title}`)
  }
})

test.describe('signed out', () => {
  test.use({ signedIn: false })
  for (const { name, width, height, touch } of VIEWPORTS.filter((v) => !v.menu)) {
    test.describe(name, () => {
      test.use({ viewport: { width, height }, hasTouch: touch, isMobile: touch })
      for (const path of ['/login', '/signup', '/esqueci-senha']) {
        test(`${path} fits`, async ({ page }) => {
          await page.goto(path)
          await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
          await shot(page, `${name}${path.replace('/', '-')}`)
          expect(await findProblems(page, false)).toEqual([])
          await page.locator('button[type=submit]').click({ trial: true })
        })
      }
    })
  }
})
