import { answerConfirm, createCategoryViaApi, expect, test, uniqueName } from './fixtures'

test('the new transaction form suggests the local date late at night', async ({ page }) => {
  // 23:30 in São Paulo: in UTC it is already the 15th.
  await page.clock.setFixedTime(new Date('2026-11-14T23:30:00-03:00'))
  await page.goto('/transacoes')
  await page.getByRole('button', { name: '+ Nova transação' }).click()
  await expect(page.getByLabel('Data')).toHaveValue('2026-11-14')
})

test('create, edit and delete a transaction', async ({ page, request }, testInfo) => {
  const category = await createCategoryViaApi(request, uniqueName(testInfo, 'Cat tx'))
  const description = uniqueName(testInfo, 'Mercado')
  const edited = uniqueName(testInfo, 'Feira')

  await page.goto('/transacoes')

  // Create
  await page.getByRole('button', { name: '+ Nova transação' }).click()
  await page.getByLabel('Descrição').fill(description)
  await page.getByLabel('Valor').fill('12,34')
  await page.getByLabel('Tipo').selectOption({ label: 'Despesa' })
  await page.getByLabel('Data').fill('2026-11-10')
  await page.getByLabel('Categoria').selectOption({ label: category.name })
  await page.getByRole('button', { name: 'Salvar' }).click()
  await expect(page.getByText('Transação criada com sucesso!')).toBeVisible()
  await expect(page.getByText(description, { exact: true })).toBeVisible()
  await expect(page.getByText(/12,34/).first()).toBeVisible()

  // Edit
  await page.getByRole('button', { name: `Editar ${description}` }).click()
  await expect(page.getByText('Editar transação')).toBeVisible()
  await expect(page.getByLabel('Descrição')).toHaveValue(description)
  await page.getByLabel('Descrição').fill(edited)
  await page.getByRole('button', { name: 'Salvar' }).click()
  await expect(page.getByText('Transação atualizada com sucesso!')).toBeVisible()
  await expect(page.getByText(edited, { exact: true })).toBeVisible()
  await expect(page.getByText(description, { exact: true })).toHaveCount(0)

  // Delete
  await page.getByRole('button', { name: `Excluir ${edited}` }).click()
  await answerConfirm(page, 'Excluir')
  await expect(page.getByText('Transação removida com sucesso!')).toBeVisible()
  await expect(page.getByText(edited, { exact: true })).toHaveCount(0)
})

test('the amount field writes the currency while typing, from the cents', async ({ page, context }, testInfo) => {
  await page.goto('/transacoes')
  await page.getByRole('button', { name: '+ Nova transação' }).click()
  const amount = page.getByLabel('Valor')
  await amount.pressSequentially('123456')
  await expect(amount).toHaveValue(/^R\$\s1\.234,56$/)
  await amount.press('Backspace')
  await expect(amount).toHaveValue(/^R\$\s123,45$/)
  for (let i = 0; i < 5; i++) await amount.press('Backspace')
  await expect(amount).toHaveValue('')
  await amount.pressSequentially('abc')
  await expect(amount).toHaveValue('')

  // A pasted number keeps its meaning.
  test.skip(testInfo.project.name !== 'desktop', 'clipboard on desktop only')
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.evaluate(() => navigator.clipboard.writeText('1234'))
  await amount.press('ControlOrMeta+v')
  await expect(amount).toHaveValue(/^R\$\s1\.234,00$/)
  await page.evaluate(() => navigator.clipboard.writeText('50 reais'))
  await amount.press('ControlOrMeta+v')
  await expect(amount).toHaveValue(/^R\$\s50,00$/)
  await page.evaluate(() => navigator.clipboard.writeText('R$ ,75'))
  await amount.press('ControlOrMeta+v')
  await expect(amount).toHaveValue(/^R\$\s0,75$/)
  await page.evaluate(() => navigator.clipboard.writeText('50 reais'))
  await amount.press('ControlOrMeta+v')
  // Not clearly one amount: the field stays as it was.
  for (const text of ['-70', '-,70', '.500', '10 e 20', 'abc']) {
    await page.evaluate((t) => navigator.clipboard.writeText(t), text)
    await amount.press('ControlOrMeta+v')
    await expect(amount).toHaveValue(/^R\$\s50,00$/)
  }
})

test('a long description is explained, and saving twice in a row creates one transaction', async ({ page, request }, testInfo) => {
  const category = await createCategoryViaApi(request, uniqueName(testInfo, 'Cat dupla'))
  let posts = 0
  page.on('request', (r) => { if (r.method() === 'POST' && r.url().endsWith('/v1/transactions')) posts++ })
  await page.goto('/transacoes')
  await page.getByRole('button', { name: '+ Nova transação' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Descrição').fill('a'.repeat(201))
  await dialog.getByLabel('Valor').fill('10,00')
  await dialog.getByLabel('Categoria').selectOption({ label: category.name })
  await dialog.getByRole('button', { name: 'Salvar' }).click()
  await expect(dialog.getByText('Descrição muito longa (máx. 200 caracteres)')).toBeVisible()

  await dialog.getByLabel('Descrição').fill(uniqueName(testInfo, 'Dupla'))
  // Both presses land before React can redraw the button as disabled.
  await dialog.getByRole('button', { name: 'Salvar' }).evaluate((el: HTMLButtonElement) => { el.click(); el.click() })
  await expect(dialog).toHaveCount(0)
  expect(posts).toBe(1)
})

test('a refused save is explained even when an equal transaction exists', async ({ page, request }, testInfo) => {
  const category = await createCategoryViaApi(request, uniqueName(testInfo, 'Cat igual'))
  const name = uniqueName(testInfo, 'Igual')
  let refuse = false
  await page.route(/\/v1\/transactions$/, (route) =>
    refuse && route.request().method() === 'POST' ? route.fulfill({ status: 429, json: { message: 'Limite de teste' } }) : route.fallback())
  await page.goto('/transacoes')
  const dialog = page.getByRole('dialog')
  const fill = async () => {
    await page.getByRole('button', { name: '+ Nova transação' }).click()
    await dialog.getByLabel('Descrição').fill(name)
    await dialog.getByLabel('Valor').fill('10,00')
    await dialog.getByLabel('Categoria').selectOption({ label: category.name })
  }
  await fill()
  await dialog.getByRole('button', { name: 'Salvar' }).click()
  await expect(dialog).toHaveCount(0)

  refuse = true
  await fill()
  await dialog.getByRole('button', { name: 'Salvar' }).click()
  await expect(dialog.getByText('Limite de teste')).toBeVisible()

  // A year with two digits is year 26, not 2026.
  await dialog.getByLabel('Data').fill('0026-11-01')
  await dialog.getByRole('button', { name: 'Salvar' }).click()
  await expect(dialog.getByText('Digite o ano com 4 dígitos.')).toBeVisible()
})

test('a save whose answer is lost is recognized, but not mistaken for an equal one', async ({ page, request }, testInfo) => {
  const category = await createCategoryViaApi(request, uniqueName(testInfo, 'Cat perdida'))
  const name = uniqueName(testInfo, 'Perdida')
  // 'answer': applied, but that answer is lost. 'request': nothing gets there.
  let lose: 'answer' | 'request' | null = 'answer'
  await page.route(/\/v1\/transactions$/, async (route) => {
    if (route.request().method() !== 'POST' || !lose) return route.fallback()
    if (lose === 'answer') {
      lose = null
      await route.fetch()
    }
    await route.abort()
  })
  await page.goto('/transacoes')
  const dialog = page.getByRole('dialog')
  const save = async () => {
    await page.getByRole('button', { name: '+ Nova transação' }).click()
    await dialog.getByLabel('Descrição').fill(name)
    await dialog.getByLabel('Valor').fill('10,00')
    await dialog.getByLabel('Categoria').selectOption({ label: category.name })
    await dialog.getByRole('button', { name: 'Salvar' }).click()
  }
  await save()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByText(name).first()).toBeVisible()

  lose = 'request'
  await save()
  await expect(dialog.getByText('Sem resposta do servidor. Confira sua conexão e tente de novo.')).toBeVisible()
})

test.describe('time of the transaction', () => {
  test('is optional, shown on the list and kept when another field is edited', async ({ page, request }, testInfo) => {
    const category = await createCategoryViaApi(request, uniqueName(testInfo, 'Cat hora'))
    const name = uniqueName(testInfo, 'Diarista')
    await page.goto('/transacoes')
    await page.getByRole('button', { name: '+ Nova transação' }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByLabel(/^Hora/)).toHaveValue('')
    await dialog.getByLabel('Descrição').fill(name)
    await dialog.getByLabel('Valor').fill('50,00')
    await dialog.getByLabel('Data').fill('2026-11-10')
    // 22:30 in São Paulo is already the 11th in UTC: the clock time must be kept as typed.
    await dialog.getByLabel(/^Hora/).fill('22:30')
    await dialog.getByLabel('Categoria').selectOption({ label: category.name })
    const posted = page.waitForRequest((r) => r.method() === 'POST' && r.url().endsWith('/v1/transactions'))
    await dialog.getByRole('button', { name: 'Salvar' }).click()
    const body = (await posted).postDataJSON()
    expect(body.date).toBe('2026-11-10T22:30:00.000Z')
    expect(body).not.toHaveProperty('time')
    await expect(page.getByText('10/11/2026 22:30').first()).toBeVisible()

    await page.getByRole('button', { name: `Editar ${name}` }).click()
    await expect(dialog.getByLabel(/^Hora/)).toHaveValue('22:30')
    await dialog.getByLabel('Descrição').fill(`${name} editada`)
    const put = page.waitForRequest((r) => r.method() === 'PUT')
    await dialog.getByRole('button', { name: 'Salvar' }).click()
    expect((await put).postDataJSON().date).toBe('2026-11-10T22:30:00.000Z')
  })

  test('is not shown when it was left blank', async ({ page, request }, testInfo) => {
    const category = await createCategoryViaApi(request, uniqueName(testInfo, 'Cat sem hora'))
    const name = uniqueName(testInfo, 'Sem hora')
    await page.goto('/transacoes')
    await page.getByRole('button', { name: '+ Nova transação' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Descrição').fill(name)
    await dialog.getByLabel('Valor').fill('50,00')
    await dialog.getByLabel('Data').fill('2026-11-09')
    await dialog.getByLabel('Categoria').selectOption({ label: category.name })
    await dialog.getByRole('button', { name: 'Salvar' }).click()
    await expect(dialog).toHaveCount(0)
    await expect(page.getByText(name, { exact: true })).toBeVisible()
    await expect(page.getByText(/09\/11\/2026 \d/)).toHaveCount(0)
    await page.getByRole('button', { name: `Editar ${name}` }).click()
    await expect(dialog.getByLabel(/^Hora/)).toHaveValue('')
  })

  test('typed halfway is explained instead of being dropped', async ({ page, request }, testInfo) => {
    const category = await createCategoryViaApi(request, uniqueName(testInfo, 'Cat meia hora'))
    let posts = 0
    page.on('request', (r) => { if (r.method() === 'POST' && r.url().endsWith('/v1/transactions')) posts++ })
    await page.goto('/transacoes')
    await page.getByRole('button', { name: '+ Nova transação' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Descrição').fill(uniqueName(testInfo, 'Meia hora'))
    await dialog.getByLabel('Valor').fill('50,00')
    await dialog.getByLabel('Categoria').selectOption({ label: category.name })
    await dialog.getByLabel(/^Hora/).focus()
    await page.keyboard.type('14')
    await dialog.getByRole('button', { name: 'Salvar' }).click()
    await expect(dialog.getByText('Complete a hora ou deixe em branco.')).toBeVisible()
    expect(posts).toBe(0)
  })
})
