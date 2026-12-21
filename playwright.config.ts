import { defineConfig, devices } from '@playwright/test'

/**
 * Tests de parcours (e2e) : l'app construite tourne contre une vraie base
 * Postgres (migrations + RLS) servie par PostgREST, derrière un faux Supabase
 * pour l'authentification. Voir e2e/README.md.
 */
const PORT = 3200
const executablePath = process.env.E2E_CHROMIUM || undefined

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: false,
  workers: 1, // les parcours modifient les mêmes commandes : un à la fois
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    launchOptions: executablePath ? { executablePath } : undefined,
  },
  projects: [{ name: 'mobile', use: { ...devices['Pixel 7'] } }],
  webServer: [
    { command: 'node e2e/stack/auth-mock.mjs', url: 'http://localhost:54321/health', reuseExistingServer: !process.env.CI },
    { command: 'bash e2e/stack/postgrest.sh', url: 'http://localhost:3001/', reuseExistingServer: !process.env.CI },
    { command: `npx next start -p ${PORT}`, url: `http://localhost:${PORT}/login`, reuseExistingServer: !process.env.CI, timeout: 60_000 },
  ],
})
