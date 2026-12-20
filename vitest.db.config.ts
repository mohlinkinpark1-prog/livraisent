import { loadEnv } from 'vite'
import { defineConfig } from 'vitest/config'
import tsconfigPaths from 'vite-tsconfig-paths'

// Tests d'intégration contre un vrai projet Supabase de dev (variables SUPABASE_TEST_*).
export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    environment: 'node',
    include: ['tests/db/**/*.test.ts'],
    testTimeout: 30_000,
    // charge .env.test (toutes les variables, pas seulement VITE_*)
    env: loadEnv('test', process.cwd(), ''),
  },
})
