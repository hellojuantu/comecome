import { expect, test } from '@playwright/test'

for (const [document, en, zh] of [['privacy', 'Privacy Policy', '隐私政策'], ['terms', 'Terms of Service', '服务条款']]) {
  test(`${document} has shareable pages in both languages`, async ({ page }) => {
    await page.goto(`/${document}.html`)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(en)
    await page.getByRole('link', { name: '简体中文' }).click()
    await expect(page).toHaveURL(new RegExp(`/zh/${document}(?:\\.html)?$`))
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(zh)
    await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN')
    await expect(page.getByRole('link', { name: 'C2Tab 首页' })).toHaveAttribute('href', '/')
    await page.getByRole('link', { name: 'English' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(en)
    await page.goto(`/${document}.html#zh`)
    await expect(page).toHaveURL(new RegExp(`/zh/${document}(?:\\.html)?$`))
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(zh)
  })
}

test('legal pages align with Settings and keep the language controls in place', async ({ page }) => {
  for (const width of [320, 850, 1280]) {
    await page.setViewportSize({ width, height: 800 })
    await page.goto('/setting')
    const brand = page.locator('.brand-link img')
    const settingsLogo = await brand.boundingBox()
    const settingsHeader = await page.locator('.page-header').boundingBox()
    let controls
    for (const path of ['/privacy.html', '/zh/privacy.html', '/terms.html', '/zh/terms.html']) {
      await page.goto(path)
      expect(await brand.boundingBox()).toEqual(settingsLogo)
      expect(await page.locator('.page-header').boundingBox()).toEqual(settingsHeader)
      const nav = page.getByRole('navigation')
      const positions = await Promise.all(['en', 'zh-CN'].map(lang => nav.locator(`[lang="${lang}"]`).boundingBox()))
      if (!controls)
        controls = positions
      expect(positions).toEqual(controls)
      expect(positions[1].x + positions[1].width).toBe(settingsHeader.x + settingsHeader.width)
    }
  }
})
