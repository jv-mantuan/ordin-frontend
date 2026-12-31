import { defineConfig, devices } from '@playwright/test'

/**
 * E2E suite (pnpm test:e2e). Playwright starts its own servers so it never touches the dev ones
 * (API 3000 / Vite 5173) or the Neon databases:
 *  - API on 3100 against local Postgres `ordin_e2e`, auth bypass (every request = master user);
 *  - Vite on 5391 with the dev-only VITE_AUTH_BYPASS (see src/lib/authBypass.ts).
 * The real-login smoke test has its own config: playwright.real-auth.config.ts.
 */
const E2E_API_URL = 'http://localhost:3100'
// Not 5174: Vite falls back to it when 5173 is busy, and a plain dev server there has no bypass.
const E2E_WEB_URL = 'http://localhost:5391'

const MOBILE = { ...devices['Desktop Chrome'], viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true }
const DESKTOP = { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } }

export default defineConfig({
  testDir: 'e2e',
  testIgnore: /real-auth[\\/]/,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: E2E_WEB_URL,
    trace: 'retain-on-failure',
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
  },
  // Every test runs as the same master user. pagination.spec.ts seeds dozens of rows that would push
  // other tests' rows off the first page, so it runs in its own phase after the others.
  projects: [
    {
      name: 'mobile',
      // A project-level testIgnore replaces the top-level one, so real-auth is repeated here.
      testIgnore: [/real-auth[\\/]/, /pagination\.spec\.ts/, /responsive\.spec\.ts/],
      use: MOBILE,
    },
    {
      name: 'desktop',
      // A project-level testIgnore replaces the top-level one, so real-auth is repeated here.
      testIgnore: [/real-auth[\\/]/, /pagination\.spec\.ts/, /responsive\.spec\.ts/],
      use: DESKTOP,
    },
    {
      // Sets its own window sizes and mocks the API, so it runs once and touches no data.
      name: 'responsive',
      testMatch: /responsive\.spec\.ts/,
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'mobile-pagination',
      testMatch: /pagination\.spec\.ts/,
      dependencies: ['mobile', 'desktop'],
      use: MOBILE,
    },
    {
      name: 'desktop-pagination',
      testMatch: /pagination\.spec\.ts/,
      dependencies: ['mobile', 'desktop'],
      use: DESKTOP,
    },
  ],
  webServer: [
    {
      command: 'node e2e/start-api.mjs',
      url: `${E2E_API_URL}/v1/categories`,
      timeout: 180_000,
      reuseExistingServer: !process.env.CI,
    },
    {
      // --bypass-lock: Vite refuses a second server in the same project, and `pnpm dev` may be open.
      command: 'pnpm exec vite --port 5391 --strictPort --bypass-lock',
      url: E2E_WEB_URL,
      timeout: 60_000,
      // Starts in ~1 s; never reuse a stray server that may lack the bypass env.
      reuseExistingServer: false,
      env: {
        VITE_API_URL: E2E_API_URL,
        VITE_AUTH_BYPASS: 'true',
        // Never contacted while the bypass is on; lib/auth.ts only requires it to be set.
        VITE_NEON_AUTH_URL: 'https://neon-auth.invalid/neondb/auth',
      },
    },
  ],
})
