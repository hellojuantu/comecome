import { expect, test } from '@playwright/test'

test('unknown URLs, including paths to individual components, return to the start page', async ({ page }) => {
  for (const path of ['/home/components/settingselection', '/missing-page']) {
    await page.goto(path)
    await expect(page).toHaveURL(new URL('/', page.url()).href)
    await expect(page.getByRole('main').getByRole('search')).toBeVisible()
  }
})
