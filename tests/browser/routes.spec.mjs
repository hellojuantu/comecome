import { expect, test } from '@playwright/test'

test('unknown URLs, including paths to individual components, return to the start page', async ({ page }) => {
  for (const path of ['/home/components/settingselection', '/missing-page']) {
    await page.goto(path)
    await expect(page).toHaveURL(new URL('/', page.url()).href)
    await expect(page.getByRole('main').getByRole('search')).toBeVisible()
  }
})

test('the initial homepage response provides link preview metadata and a Home Screen icon', async ({ request }) => {
  const homepage = await request.get('/')
  const html = await homepage.text()
  expect(html).toContain('<meta property="og:title" content="C2Tab">')
  expect(html).toContain('<meta property="og:description" content=')
  expect(html).toContain('<link rel="apple-touch-icon" href="/apple-touch-icon.png" sizes="180x180">')

  const icon = await request.get('/apple-touch-icon.png')
  expect(icon.ok()).toBe(true)
  expect(icon.headers()['content-type']).toContain('image/png')
})
