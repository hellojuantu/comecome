import { expect, test } from '@playwright/test'
import { writeBrowserState } from './support/browser-state.mjs'

for (const width of [1440, 320]) {
  test(`the expanded WebDAV form fits the settings layout at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 850 })
    await page.goto('/setting')
    await expect(page.getByText('Encrypted cloud backup · WebDAV')).toHaveCount(0)
    await page.goto('/setting?backup=webdav')

    const backup = page.getByRole('region', { name: 'Sync and backups', exact: true })
    await backup.getByText('Encrypted cloud backup · WebDAV', { exact: true }).click()
    const url = backup.getByLabel('WebDAV file URL', { exact: true })
    const passphrase = backup.getByLabel('Encryption passphrase', { exact: true })
    await expect(url).toHaveCSS('font-size', '16px')
    await expect(passphrase).toHaveCSS('font-size', '16px')
    const [section, field] = await Promise.all([backup.boundingBox(), url.boundingBox()])
    expect(field.x + field.width).toBeLessThanOrEqual(section.x + section.width)
    const account = await backup.getByLabel('Account (optional)', { exact: true }).boundingBox()
    const password = await backup.getByLabel('WebDAV app password', { exact: true }).boundingBox()
    if (width === 1440) {
      expect(account.y).toBe(password.y)
      expect(account.x + account.width).toBeLessThanOrEqual(password.x)
    }
    else {
      expect(account.x).toBe(password.x)
      expect(account.y + account.height).toBeLessThanOrEqual(password.y)
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)

    await url.fill('https://dav.example.com/c2tab.bin')
    await passphrase.fill('test passphrase')
    await expect(backup.getByRole('button', { name: 'Save to cloud' })).toBeEnabled()
  })
}

test('backup controls follow appearance without taking on the palette accent', async ({ page }) => {
  async function selectAppearance(theme, appearance) {
    await page.goto('/setting')
    await page.getByLabel('Theme palette', { exact: true }).selectOption(theme)
    await page.getByLabel('Appearance', { exact: true }).selectOption(appearance)
    await page.getByRole('link', { name: 'Back to home', exact: true }).click()
    await expect(page).toHaveURL('/')
    await page.goto('/setting?backup=webdav')

    const backup = page.getByRole('region', { name: 'Sync and backups', exact: true })
    await backup.getByText('Encrypted cloud backup · WebDAV', { exact: true }).click()
    const url = backup.getByLabel('WebDAV file URL', { exact: true })
    await url.focus()
    return url.evaluate((field) => {
      const style = getComputedStyle(field)
      return {
        accent: style.getPropertyValue('--primary-c').trim(),
        border: style.borderTopColor,
        focus: style.outlineColor,
        surface: style.backgroundColor,
      }
    })
  }

  const ocean = await selectAppearance('VastOcean', 'light')
  const desert = await selectAppearance('EndlessDesert', 'light')
  expect(ocean.accent).not.toBe(desert.accent)
  expect([ocean.border, ocean.focus, ocean.surface]).toEqual([desert.border, desert.focus, desert.surface])
  expect(ocean.border).not.toBe(ocean.surface)
  expect(ocean.focus).not.toBe(ocean.surface)

  const dark = await selectAppearance('EndlessDesert', 'dark')
  expect(dark.border).not.toBe(desert.border)
  expect(dark.surface).not.toBe(desert.surface)
  expect(dark.focus).not.toBe(dark.surface)
})

test('the Drive popover points at the center of the cloud icon on narrow and wide screens', async ({ page }) => {
  await page.goto('/privacy.html')
  await writeBrowserState(page, { driveStatus: 'file-changed', driveClient: 'device', driveRevision: null, drivePending: null })
  for (const width of [320, 1280]) {
    await page.setViewportSize({ width, height: 800 })
    await page.goto('/')
    const status = page.getByRole('button', { name: 'Sync paused' })
    await status.click()
    const arrow = page.locator('.n-popover-arrow')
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
