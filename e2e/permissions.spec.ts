import type { Page } from '@playwright/test'
import { answerConfirm, E2E_USER, expect, test } from './fixtures'

const DENIED = 'Você não tem permissão para acessar esta área.'
const NO_ACCESS = 'Você não tem acesso a esta tela'

/** The e2e API always answers as the master user, so restricted users are simulated on /v1/me. */
async function mockPermissions(page: Page, initial: string[]) {
  const state = { permissions: initial }
  await page.route('**/v1/me', (route) =>
    route.fulfill({
      json: { data: { id: E2E_USER.id, name: E2E_USER.name, email: E2E_USER.email, permissions: state.permissions, createdAt: '2026-01-01T00:00:00.000Z' } },
    }),
  )
  return state
}

const menu = (page: Page) => page.getByRole('navigation').getByRole('link')

test('basic only: no services or users, in the menu or by URL', async ({ page }) => {
  await mockPermissions(page, ['basic'])
  const forbidden: string[] = []
  page.on('request', (r) => /\/v1\/(services|users)/.test(r.url()) && forbidden.push(r.url()))

  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()
  await expect(menu(page)).toHaveText(['Dashboard', 'Transações', 'Categorias'])

  for (const path of ['/servicos', '/usuarios']) {
    await page.goto(path)
    await expect(page.getByRole('heading', { name: NO_ACCESS })).toBeVisible()
  }
  expect(forbidden).toEqual([])
  await page.getByRole('link', { name: 'Ir para o Dashboard' }).click()
  await expect(page).toHaveURL(/\/$/)
})

test('services only: lands on services and cannot open the basic screens', async ({ page }) => {
  await mockPermissions(page, ['services'])
  await page.goto('/')
  await expect(page).toHaveURL(/\/servicos$/)
  await expect(page.getByRole('heading', { name: 'Serviços' })).toBeVisible()
  await expect(menu(page)).toHaveText(['Serviços'])

  for (const path of ['/transacoes', '/categorias']) {
    await page.goto(path)
    await expect(page.getByRole('heading', { name: NO_ACCESS })).toBeVisible()
  }
})

test('no permission: explains it, keeps the profile, and recovers once granted', async ({ page }) => {
  const state = await mockPermissions(page, [])
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Sua conta ainda não tem acesso a nenhuma tela' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Sair' })).toBeVisible()

  await page.getByRole('link', { name: 'Perfil' }).click()
  await expect(page.getByRole('heading', { name: 'Perfil' })).toBeVisible()

  await page.goto('/')
  state.permissions = ['basic']
  await page.getByRole('button', { name: 'Verificar de novo' }).click()
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()
})

test('a permission removed while the app is open closes the screen', async ({ page }) => {
  const state = await mockPermissions(page, ['basic', 'services'])
  await page.route('**/v1/services**', (route) => route.fulfill({ status: 403, json: { message: DENIED } }))
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()

  state.permissions = ['basic']
  await menu(page).filter({ hasText: 'Serviços' }).click()
  await expect(page.getByRole('heading', { name: NO_ACCESS })).toBeVisible()
  await expect(menu(page)).toHaveText(['Dashboard', 'Transações', 'Categorias'])
})

test('a failed permission lookup offers a retry', async ({ page }) => {
  await page.route('**/v1/me', (route) => route.fulfill({ status: 500, json: { message: 'Erro interno' } }))
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Não foi possível carregar sua conta' })).toBeVisible()
  await page.unroute('**/v1/me')
  await page.getByRole('button', { name: 'Tentar de novo' }).click()
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()
})

test('master manages the permissions of another user', async ({ page }, testInfo) => {
  const name = `Convidado ${testInfo.project.name}`
  const sw = (label: string) => page.getByRole('switch', { name: `${label} para ${name}` })

  await page.goto('/')
  await menu(page).filter({ hasText: 'Usuários' }).click()
  await expect(page.getByRole('heading', { name: 'Usuários' })).toBeVisible()
  await expect(sw('Básico')).toBeChecked()
  await expect(sw('Serviços')).not.toBeChecked()

  await sw('Serviços').click()
  await expect(page.getByText(`Permissões de ${name} atualizadas.`).first()).toBeVisible()
  await expect(sw('Serviços')).toBeChecked()
  await page.reload()
  await expect(sw('Serviços')).toBeChecked()

  // Granting master asks first; declining changes nothing.
  await sw('Master').click()
  await answerConfirm(page, 'Cancelar')
  await expect(sw('Master')).not.toBeChecked()
  await sw('Master').click()
  await answerConfirm(page, 'Tornar master')
  await expect(sw('Master')).toBeChecked()
  await expect(sw('Básico')).toBeDisabled()

  await sw('Master').click()
  await expect(sw('Master')).not.toBeChecked()
  await expect(sw('Serviços')).toBeChecked()

  // Leaves the guest as it was seeded: a local run may reuse this API without truncating.
  await sw('Serviços').click()
  await expect(sw('Serviços')).not.toBeChecked()

  // The master cannot lock themselves out.
  await expect(page.getByRole('switch', { name: 'Master para Master', exact: true })).toBeDisabled()
})
