import { expect, test } from '@playwright/test'
import { writeBrowserState } from './support/browser-state.mjs'

test('the Drive popover points at the center of the cloud icon on narrow and wide screens', async ({ page }) => {
  await page.goto('/privacy.html')
  await writeBrowserState(page, { driveStatus: 'file-changed', driveClient: 'device', driveRevision: null, drivePending: null })
  for (const width of [320, 1280]) {
    await page.setViewportSize({ width, height: 800 })
    await page.goto('/')
    const status = page.getByRole('button', { name: 'Sync paused' })
    await status.click()
    const panel = page.getByRole('group', { name: 'Google Drive', exact: true })
    const arrow = page.locator('.n-popover').filter({ has: panel }).locator('.n-popover-arrow')
    await expect(arrow).toBeVisible()
    await expect.poll(async () => {
      const icon = await status.locator('[aria-hidden="true"]').boundingBox()
      const tip = await arrow.boundingBox()
      return Math.abs((tip.x + tip.width / 2) - (icon.x + icon.width / 2))
    }).toBeLessThanOrEqual(1)
  }
})

for (const locale of ['en-US', 'zh-CN']) {
  test.describe(`settings actions in ${locale}`, () => {
    test.use({ locale, hasTouch: true, isMobile: true })

    test('keep labels beside aligned, equally divided action columns', async ({ page }) => {
      await page.goto('/privacy.html')
      await writeBrowserState(page, { driveStatus: 'file-changed', driveClient: 'device', driveRevision: null, drivePending: null })
      await page.goto('/setting')
      const zh = locale === 'zh-CN'
      const backup = page.getByRole('region', { name: zh ? '同步与备份' : 'Sync and backups' })
      await expect(backup).toHaveText(zh
        ? /^同步与备份\s*Google Drive 同步\s*断开\s*本地备份文件\s*导出 JSON\s*导入 JSON$/
        : /^Sync and backups\s*Google Drive sync\s*Disconnect\s*Local backup file\s*Export JSON\s*Import JSON$/, { useInnerText: true })
      const rows = page.locator('.preference-tools .preference-row')
      await expect(rows).toHaveCount(3)

      for (const width of [320, 360, 390, 1280]) {
        await page.setViewportSize({ width, height: 800 })
        const columns = []
        for (const row of await rows.all()) {
          const label = await row.getByRole('heading').boundingBox()
          const buttons = await row.getByRole('button').all()
          const boxes = await Promise.all(buttons.map(button => button.boundingBox()))
          for (const box of boxes) {
            expect(box.x).toBeGreaterThan(label.x + label.width)
            expect(Math.abs(box.y + box.height / 2 - label.y - label.height / 2)).toBeLessThan(1)
            expect(box.height).toBe(44)
            expect(Math.abs(box.width - boxes[0].width)).toBeLessThan(1)
          }
          columns.push([boxes[0].x - label.x, boxes.at(-1).x + boxes.at(-1).width - label.x])
        }
        for (const [left, right] of columns) {
          expect(Math.abs(left - columns[0][0])).toBeLessThan(1)
          expect(Math.abs(right - columns[0][1])).toBeLessThan(1)
        }
      }

      await page.setViewportSize({ width: 240, height: 800 })
      await page.addStyleTag({ content: 'html { font-size: 200% } .preference-tools :is(h3, button) { font-size: 2rem }' })
      for (const row of await rows.all()) {
        const label = await row.getByRole('heading').boundingBox()
        const button = await row.getByRole('button').first().boundingBox()
        expect(button.y).toBeGreaterThanOrEqual(label.y + label.height)
        for (const control of await row.getByRole('button').all())
          expect(await control.evaluate(el => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight)).toBe(true)
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(240)
    })
  })
}
