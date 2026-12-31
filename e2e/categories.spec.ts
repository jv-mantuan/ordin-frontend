import { expect, test, uniqueName } from './fixtures'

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
  let message = ''
  page.once('dialog', (dialog) => {
    message = dialog.message()
    void dialog.dismiss()
  })
  await page.getByRole('button', { name: `Excluir ${renamed}` }).click()
  expect(message).toContain('todas as transações dela')
  await expect(row(renamed)).toBeVisible()

  page.once('dialog', (dialog) => void dialog.accept())
  await page.getByRole('button', { name: `Excluir ${renamed}` }).click()
  await expect(row(renamed)).toHaveCount(0)
})

test('an empty name is rejected', async ({ page }) => {
  await page.goto('/categorias')
  await page.getByRole('button', { name: '+ Nova categoria' }).click()
  await page.getByRole('button', { name: 'Salvar' }).click()
  await expect(page.getByText('Nova categoria', { exact: true })).toBeVisible()
  await expect(page.getByText('Categoria criada com sucesso!')).toHaveCount(0)
})
