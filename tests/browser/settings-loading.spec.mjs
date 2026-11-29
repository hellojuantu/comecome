import { expect, test } from '@playwright/test'

test('a slow settings panel shows one text-free indicator until it opens', async ({ page }) => {
  const chunk = /\/assets\/MainSetting-[^/]+\.js$/
  let requests = 0
  const gate = Promise.withResolvers()
  await page.route(chunk, async (route) => {
    requests++
    await gate.promise
    await route.continue()
  })
  await page.goto('/')
  const settingsLink = page.getByRole('link', { name: 'Settings', exact: true })
  const loading = page.getByRole('status', { name: 'Loading settings' })
  const theme = page.getByRole('combobox', { name: 'Theme palette' })

  try {
    await Promise.all([page.waitForRequest(chunk), settingsLink.click()])
    await expect(page.getByRole('navigation', { name: 'Settings pages' })).toBeVisible()
    await expect(loading).toBeVisible()
    await expect(loading).toHaveText('')
    const spinner = loading.locator('svg')
    await expect(spinner).toBeVisible()
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await expect(spinner).toHaveCSS('animation-name', 'none')
    await expect(theme).toHaveCount(0)
  }
  finally {
    gate.resolve()
  }
  await expect(theme).toBeVisible()
  await expect(loading).toHaveCount(0)

  await page.getByRole('link', { name: 'Back to home' }).click()
  await settingsLink.click()
  await expect(theme).toBeVisible()
  await expect(loading).toHaveCount(0)
  expect(requests).toBe(1)
})
