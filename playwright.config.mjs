import { defineConfig } from '@playwright/test'

const port = 4173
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
