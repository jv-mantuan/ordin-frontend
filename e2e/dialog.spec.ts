import { expect, test } from './fixtures'
import type { Page } from '@playwright/test'

const openForm = async (page: Page) => {
  await page.goto('/transacoes')
  await page.getByRole('button', { name: '+ Nova transação' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  return dialog
}

test('Esc closes the dialog after pressing one of its texts', async ({ page }) => {
  const dialog = await openForm(page)
  await dialog.getByRole('heading', { name: 'Nova transação' }).click()
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
})

test('a tap outside closes the dialog and does not reach what is behind it', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'touch only')
  await page.goto('/transacoes')
  const signOut = (await page.getByRole('button', { name: 'Sair' }).boundingBox())!
  const dialog = await openForm(page)
  await page.touchscreen.tap(signOut.x + signOut.width / 2, signOut.y + signOut.height / 2)
  await expect(dialog).toHaveCount(0)
  await page.waitForTimeout(500)
  await expect(page).toHaveURL(/\/transacoes$/)
})

test('letting go outside after pressing inside keeps the form', async ({ page, isMobile }) => {
  test.skip(isMobile, 'mouse only')
  const dialog = await openForm(page)
  const field = (await dialog.getByLabel('Descrição').boundingBox())!
  await page.mouse.move(field.x + 20, field.y + 10)
  await page.mouse.down()
  await page.mouse.move(5, 5, { steps: 4 })
  await page.mouse.up()
  await expect(dialog).toBeVisible()
})

for (const [path, open, field, api] of [
  ['/categorias', '+ Nova categoria', 'Nome', '/v1/categories'],
  ['/servicos', '+ Novo serviço', 'Nome', '/v1/services'],
] as const) {
  test(`saving twice in a row sends one request (${path})`, async ({ page }) => {
    let posts = 0
    await page.route(`**${api}`, async (route) => {
      if (route.request().method() !== 'POST') return route.fallback()
      posts++
      await new Promise((r) => setTimeout(r, 300))
      await route.fulfill({ status: 201, json: { data: { id: 'x', name: 'Dupla' }, metadata: { requestId: 'x', timestamp: '' } } })
    })
    await page.goto(path)
    await page.getByRole('button', { name: open }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel(field).first().fill('Dupla')
    if (path === '/servicos') await dialog.getByLabel('Valor').first().fill('10,00')
    // Both presses land before React can redraw the button as disabled.
    await dialog.getByRole('button', { name: 'Salvar' }).evaluate((el: HTMLButtonElement) => { el.click(); el.click() })
    await expect(dialog).toHaveCount(0)
    expect(posts).toBe(1)
  })
}
