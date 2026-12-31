import { answerConfirm, createCategoryViaApi, E2E_API_URL, expect, test, uniqueName } from './fixtures'

test('create, rename and delete a category', async ({ page }, testInfo) => {
  const name = uniqueName(testInfo, 'Cat')
  const renamed = uniqueName(testInfo, 'Cat renomeada')
  // The row's own button: the name alone may also appear in the "Última categoria" card.
  const row = (category: string) => page.getByRole('button', { name: `Editar ${category}`, exact: true })

  await page.goto('/categorias')

  // Create
  await page.getByRole('button', { name: '+ Nova categoria' }).click()
  await page.getByPlaceholder('Ex.: Alimentação').fill(name)
  await page.getByRole('button', { name: 'Salvar' }).click()
  await expect(page.getByText('Categoria criada com sucesso!')).toBeVisible()
  await expect(row(name)).toBeVisible()

  // Rename
  await page.getByRole('button', { name: `Editar ${name}` }).click()
  await expect(page.getByText('Editar categoria')).toBeVisible()
  await page.getByPlaceholder('Ex.: Alimentação').fill(renamed)
  await page.getByRole('button', { name: 'Salvar' }).click()
  await expect(page.getByText('Categoria atualizada com sucesso!')).toBeVisible()
  await expect(row(renamed)).toBeVisible()
  await expect(row(name)).toHaveCount(0)

  // Delete: dismissing the confirmation keeps the category
  await page.getByRole('button', { name: `Excluir ${renamed}` }).click()
  await expect(page.getByRole('alertdialog')).toContainText('todas as transações dela')
  // Focus starts on the safe answer, and goes back to the row's button afterwards.
  await expect(page.getByRole('button', { name: 'Cancelar', exact: true })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('alertdialog')).toHaveCount(0)
  await expect(page.getByRole('button', { name: `Excluir ${renamed}` })).toBeFocused()
  await expect(row(renamed)).toBeVisible()

  await page.getByRole('button', { name: `Excluir ${renamed}` }).click()
  await answerConfirm(page, 'Excluir')
  await expect(row(renamed)).toHaveCount(0)
})

test('an empty name is rejected', async ({ page }) => {
  await page.goto('/categorias')
  await page.getByRole('button', { name: '+ Nova categoria' }).click()
  await page.getByRole('button', { name: 'Salvar' }).click()
  await expect(page.getByText('Nova categoria', { exact: true })).toBeVisible()
  await expect(page.getByText('Categoria criada com sucesso!')).toHaveCount(0)
})

test('renaming and deleting a category reach the other screens without a reload', async ({ page, request }, testInfo) => {
  const category = await createCategoryViaApi(request, uniqueName(testInfo, 'Cat antiga'))
  const renamed = uniqueName(testInfo, 'Cat nova')
  const name = uniqueName(testInfo, 'Tx renomeada')
  const res = await request.post(`${E2E_API_URL}/v1/transactions`, {
    headers: { Authorization: 'Bearer e2e' },
    data: { name, amount: 10, type: 1, date: '2037-01-05T00:00:00Z', categoryId: category.id },
  })
  expect(res.ok()).toBeTruthy()
  const go = (screen: string) => page.getByRole('link', { name: screen, exact: true }).click()

  await page.goto('/transacoes')
  await expect(page.getByText(name, { exact: true })).toBeVisible()
  await go('Categorias')
  await page.getByRole('button', { name: `Editar ${category.name}` }).click()
  await page.getByPlaceholder('Ex.: Alimentação').fill(renamed)
  await page.getByRole('button', { name: 'Salvar' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await go('Transações')
  await expect(page.getByText(renamed, { exact: true })).toBeVisible()
  await expect(page.getByText(category.name, { exact: true })).toHaveCount(0)

  await go('Categorias')
  await page.getByRole('button', { name: `Excluir ${renamed}` }).click()
  await answerConfirm(page, 'Excluir')
  await expect(page.getByRole('button', { name: `Editar ${renamed}` })).toHaveCount(0)
  await go('Transações')
  await expect(page.getByText(name, { exact: true })).toHaveCount(0)
})

test('a list that fails to load is not shown as empty', async ({ page }) => {
  await page.route('**/v1/categories', (route) => route.fulfill({ status: 500, json: { message: 'x' } }))
  await page.goto('/categorias')
  await expect(page.getByText('Não foi possível carregar as categorias.', { exact: false })).toBeVisible({ timeout: 15_000 })
  await expect(page.getByText('Você ainda não tem categorias')).toHaveCount(0)
})

test('the form explains long names and the reason given by the API', async ({ page }) => {
  await page.route('**/v1/categories', (route) =>
    route.request().method() === 'POST' ? route.fulfill({ status: 403, json: { message: 'Você atingiu o limite de 200 categorias.' } }) : route.fallback())
  await page.goto('/categorias')
  await page.getByRole('button', { name: '+ Nova categoria' }).click()
  const name = page.getByRole('dialog').getByLabel('Nome')
  await name.fill('a'.repeat(101))
  await page.getByRole('button', { name: 'Salvar' }).click()
  await expect(page.getByText('Nome muito longo (máx. 100 caracteres)')).toBeVisible()
  await name.fill('Mais uma')
  await page.getByRole('button', { name: 'Salvar' }).click()
  await expect(page.getByText('Você atingiu o limite de 200 categorias.')).toBeVisible()
})

test('a repeated name is refused and the form says why', async ({ page, request }, testInfo) => {
  const category = await createCategoryViaApi(request, uniqueName(testInfo, 'Cat única'))
  await page.goto('/categorias')
  await page.getByRole('button', { name: '+ Nova categoria' }).click()
  await page.getByRole('dialog').getByLabel('Nome').fill(category.name.toUpperCase())
  await page.getByRole('button', { name: 'Salvar' }).click()
  await expect(page.getByRole('dialog').getByText('Você já tem uma categoria com esse nome.')).toBeVisible()
})
