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

test('a cold bookmark editor opens the lists and their controls together', async ({ page }) => {
  const chunk = /\/assets\/BookmarkEditor-[^/]+\.js$/
  let requests = 0
  const gate = Promise.withResolvers()
  await page.route(chunk, async (route) => {
    requests++
    await gate.promise
    await route.continue()
  })

  const edit = page.getByRole('link', { name: 'Edit bookmarks', exact: true })
  const loading = page.getByRole('status', { name: 'Loading settings' })
  const addCategory = page.getByRole('button', { name: 'Add category' })
  const addGroup = page.getByRole('button', { name: 'Add group' })
  const importLink = page.getByRole('link', { name: 'Import & organize', exact: true })
  const bookmark = page.getByRole('button', { name: 'X', exact: true })

  try {
    await page.goto('/')
    await expect(page.getByRole('link', { name: 'X', exact: true })).toBeVisible()
    await page.getByRole('link', { name: 'Settings', exact: true }).click()
    await expect(page.getByRole('combobox', { name: 'Theme palette' })).toBeVisible()
    expect(requests).toBe(0)
    await Promise.all([page.waitForRequest(chunk), edit.click()])
    await expect(edit).toHaveAttribute('aria-current', 'page')
    await expect(loading).toBeVisible()
    await expect(loading).toHaveText('')
    await expect(loading.locator('svg')).toBeVisible()
    await expect(addCategory).toHaveCount(0)
    await expect(addGroup).toHaveCount(0)
    await expect(importLink).toHaveCount(0)
  }
  finally {
    gate.resolve()
  }

  await expect(bookmark).toBeVisible()
  await expect(addCategory).toBeVisible()
  await expect(addGroup).toBeVisible()
  await expect(importLink).toBeVisible()
  await expect(loading).toHaveCount(0)

  await page.getByRole('link', { name: 'Preferences', exact: true }).click()
  await edit.click()
  await expect(bookmark).toBeVisible()
  await expect(loading).toHaveCount(0)
  expect(requests).toBe(1)
})
