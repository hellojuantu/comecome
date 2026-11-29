import { expect, test } from '@playwright/test'
import { writeBrowserState } from './support/browser-state.mjs'

test.use({ locale: 'en-US', timezoneId: 'Asia/Shanghai' })

test('daily bookmarks use the same international picks in both languages and advance at local midnight with a custom catalog', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-11-27T15:59:00Z') })
  const custom = [{
    id: 1,
    name: 'My bookmarks',
    groupList: [{
      id: 1,
      name: 'Reading',
      siteList: [{ id: 1, name: '我的收藏', url: 'https://example.org/zh/' }],
    }],
  }]
  await page.goto('/')
  await writeBrowserState(page, {
    catalog: JSON.stringify(custom),
    settings: JSON.stringify({ catalogSource: 'custom', openInNewTab: false }),
  })
  await page.reload()
  const banner = page.getByRole('link', { name: /Daily bookmark/ })
  await expect(banner).toHaveAttribute('href', 'https://ocw.mit.edu/')
  await expect(banner).toHaveAttribute('target', '_self')
  await expect(page.getByRole('link', { name: '我的收藏', exact: true })).toBeVisible()

  await page.clock.fastForward(60_000)
  await expect(banner).toHaveAttribute('href', 'https://www.theleagueofmoveabletype.com/')

  await page.getByRole('link', { name: 'Settings', exact: true }).click()
  await page.getByLabel('Interface language', { exact: true }).selectOption('zh-CN')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByRole('link', { name: '今日书签 The League' })).toHaveAttribute('href', 'https://www.theleagueofmoveabletype.com/')
  await expect(page.getByRole('link', { name: '我的收藏', exact: true })).toBeVisible()
})
