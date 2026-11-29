import { defineConfig } from '@playwright/test'

const port = Number(process.env.C2TAB_TEST_PORT ?? 4173)
if (!Number.isInteger(port) || port < 1 || port > 65535)
  throw new Error('C2TAB_TEST_PORT must be an integer from 1 to 65535')
const baseURL = `http://127.0.0.1:${port}`

export default defineConfig({
  testDir: './tests/browser',
  workers: 1,
  use: {
    baseURL,
    browserName: 'chromium',
    locale: 'en-US',
    trace: process.env.CI ? 'retain-on-failure' : 'off',
  },
  webServer: {
    command: `npm run preview -- --host 127.0.0.1 --port ${port} --strictPort`,
    url: baseURL,
    reuseExistingServer: false,
  },
})
