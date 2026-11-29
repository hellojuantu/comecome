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
