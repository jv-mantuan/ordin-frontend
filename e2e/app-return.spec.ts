import { expect, test, type Page } from '@playwright/test'

const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 6) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36'

/** Where the page tries to go by itself. The test browser has no app to open, so the address never changes. */
async function departures(page: Page) {
  const urls: string[] = []
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Page.enable')
  cdp.on('Page.frameRequestedNavigation', ({ url }) => urls.push(url))
  return urls
}

test.describe('on Android', () => {
  test.use({ userAgent: ANDROID })

  test('the code goes to the Ordin app alone, and leaves the address', async ({ page }) => {
    await page.goto('/app/retorno.html?neon_auth_session_verifier=a%23b%26c&next=https%3A%2F%2Fexample.com')
    await expect(page.getByRole('link', { name: 'Abrir o Ordin' })).toHaveAttribute(
      'href',
      'intent://auth?neon_auth_session_verifier=a%23b%26c#Intent;scheme=ordin;package=app.ordin.mobile;end',
    )
    expect(new URL(page.url()).search).toBe('')
  })

  test('the app opens by itself, without a touch', async ({ page }) => {
    const urls = await departures(page)
    await page.goto('/app/retorno.html?neon_auth_session_verifier=code')
    await expect
      .poll(() => urls)
      .toContain('intent://auth?neon_auth_session_verifier=code#Intent;scheme=ordin;package=app.ordin.mobile;end')
  })

  test('without a code, as after a reload, it says what to do', async ({ page }) => {
    await page.goto('/app/retorno.html')
    await expect(page.getByText('volte ao app e entre de novo')).toBeVisible()
    await expect(page.getByRole('link')).toHaveCount(0)
  })
})

test('a phone that shows sites as on a computer still has the button, with the error that came', async ({ page }) => {
  const urls = await departures(page)
  await page.goto('/app/retorno.html?error=access_denied')
  await expect(page.getByRole('link', { name: 'Abrir o Ordin' })).toHaveAttribute(
    'href',
    'intent://auth?error=access_denied#Intent;scheme=ordin;package=app.ordin.mobile;end',
  )
  await expect(page.getByText('Ele só funciona no celular')).toBeVisible()
  expect(urls.filter((url) => url.startsWith('intent:'))).toEqual([])
})

test('the file of versions is what the app expects', async ({ request }) => {
  const { latest, minimum, url } = await (await request.get('/app/versao.json')).json()
  for (const version of [latest, minimum]) expect(version).toMatch(/^\d+\.\d+\.\d+$/)
  expect(url).toMatch(/^https:\/\//)
})
