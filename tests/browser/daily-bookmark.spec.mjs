import { expect, test } from '@playwright/test'
import { writeBrowserState } from './support/browser-state.mjs'

test.use({ locale: 'en-US', timezoneId: 'Asia/Shanghai' })

test('the daily bookmark and image rotate at local midnight with a custom catalog in either language', async ({ page }) => {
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
  await expect(banner.locator('img')).toHaveAttribute('src', '/img/daily-coast.jpg')
  await expect(page.getByRole('link', { name: '我的收藏', exact: true })).toBeVisible()

  await page.clock.fastForward(60_000)
  await expect(banner).toHaveAttribute('href', 'https://bandcamp.com/')
  await expect(banner.locator('img')).toHaveAttribute('src', '/img/daily-lake.jpg')

  await page.getByRole('link', { name: 'Settings', exact: true }).click()
  await page.getByLabel('Interface language', { exact: true }).selectOption('zh-CN')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  const translatedBanner = page.getByRole('link', { name: '今日书签 Bandcamp' })
  await expect(translatedBanner).toHaveAttribute('href', 'https://bandcamp.com/')
  await expect(translatedBanner.locator('img')).toHaveAttribute('src', '/img/daily-lake.jpg')
  await expect(page.getByRole('link', { name: '我的收藏', exact: true })).toBeVisible()

  await page.reload()
  await expect(translatedBanner.locator('img')).toHaveAttribute('src', '/img/daily-lake.jpg')
  await page.clock.fastForward(86_400_000)
  const nextImage = page.locator('.daily-bookmark img')
  await expect(nextImage).toHaveAttribute('src', '/img/daily-dunes.jpg')
  await nextImage.scrollIntoViewIfNeeded()
  await expect.poll(() => nextImage.evaluate(image => image.naturalWidth)).toBe(1440)
})

test('daily picks use each bookmark once before shuffling to a different order', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-11-27T12:00:00+08:00') })
  await page.goto('/')
  const banner = page.getByRole('link', { name: /Daily bookmark/ })
  const picks = [await banner.getAttribute('href')]
  for (let index = 1; index < 12; index++) {
    await page.clock.fastForward(86_400_000)
    await expect(banner).not.toHaveAttribute('href', picks.at(-1))
    picks.push(await banner.getAttribute('href'))
  }
  const first = picks.slice(0, 6)
  const second = picks.slice(6)
  expect(new Set(first).size).toBe(6)
  expect(new Set(second)).toEqual(new Set(first))
  expect(second).not.toEqual(first)
})
