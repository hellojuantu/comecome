import { expect, test } from '@playwright/test'

for (const width of [320, 1440]) {
  test(`the restore and import actions share their visual treatment at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 700 })
    await page.goto('/setting')
    const reset = page.getByRole('group', { name: 'Settings actions' }).getByRole('button', { name: 'Restore defaults' })
    await expect(reset).toBeVisible()

    async function appearance(action) {
      return action.evaluate((element) => {
        const style = getComputedStyle(element)
        const icon = element.querySelector('[aria-hidden="true"]')
        const iconStyle = getComputedStyle(icon)
        return {
          color: style.color,
          background: style.backgroundColor,
          fontFamily: style.fontFamily,
          fontSize: style.fontSize,
          fontWeight: style.fontWeight,
          lineHeight: style.lineHeight,
          padding: style.padding,
          gap: style.columnGap,
          height: element.getBoundingClientRect().height,
          iconWidth: icon.getBoundingClientRect().width,
          iconHeight: icon.getBoundingClientRect().height,
          iconColor: iconStyle.color,
        }
      })
    }

    const resetAppearance = await appearance(reset)
    await reset.hover()
    const resetHover = await reset.evaluate(element => getComputedStyle(element).color)
    await page.goto('/setting/bookmarks')
    const importAction = page.getByRole('group', { name: 'Settings actions' }).getByRole('link', { name: 'Import & organize' })
    await expect(importAction).toBeVisible()
    expect(await appearance(importAction)).toEqual(resetAppearance)
    await importAction.hover()
    expect(await importAction.evaluate(element => getComputedStyle(element).color)).toBe(resetHover)
  })
}

for (const width of [1440, 320]) {
  test(`at ${width}px restore is on the left of the preferences action bar`, async ({ page }) => {
    await page.setViewportSize({ width, height: 700 })
    await page.goto('/setting')
    const footer = page.getByRole('group', { name: 'Settings actions' })
    const reset = footer.getByRole('button', { name: 'Restore defaults' })
    const cancel = footer.getByRole('link', { name: 'Cancel' })
    const save = footer.getByRole('button', { name: 'Save', exact: true })
    await expect(page.getByRole('button', { name: 'Restore defaults' })).toHaveCount(1)
    await expect(reset.locator('[aria-hidden="true"]')).toBeVisible()
    await expect(reset).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
    for (const control of [reset, cancel, save])
      await expect(control).toBeInViewport({ ratio: 1 })
    const [left, middle, right] = await Promise.all([reset, cancel, save].map(control => control.boundingBox()))
    expect(left.height).toBeGreaterThanOrEqual(44)
    expect(left.x + left.width).toBeLessThan(middle.x)
    expect(middle.x + middle.width).toBeLessThan(right.x)
    expect(Math.abs((left.y + left.height / 2) - (right.y + right.height / 2))).toBeLessThan(2)
  })
}

test('dismissing restore keeps the saved catalog and preferences, accepting resets both', async ({ page }) => {
  await page.goto('/setting/bookmarks')
  await page.getByRole('button', { name: 'X', exact: true }).click()
  const edit = page.getByRole('dialog', { name: 'Edit bookmark' })
  await edit.getByPlaceholder('Name', { exact: true }).fill('My X bookmark')
  await edit.getByRole('button', { name: 'Apply', exact: true }).click()
  const save = page.getByRole('button', { name: 'Save', exact: true })
  await save.click()
  const bookmark = page.getByRole('link', { name: 'My X bookmark', exact: true })
  await expect(bookmark).toBeVisible()

  await page.goto('/setting')
  const banner = page.getByRole('switch', { name: 'Show the home banner' })
  await banner.uncheck()
  await save.click()
  await expect(page).toHaveURL('/')

  await page.goto('/setting')
  const reset = page.getByRole('button', { name: 'Restore defaults' })
  const prompt = 'Delete the custom catalog on this device and reset the catalog source and preferences to their defaults?'
  page.once('dialog', async (dialog) => {
    const text = dialog.message()
    await dialog.dismiss()
    expect(text).toBe(prompt)
  })
  await reset.click()
  await expect(page).toHaveURL('/setting')
  await page.reload()
  await expect(page.getByLabel('Catalog source')).toHaveValue('custom')
  await expect(banner).not.toBeChecked()
  await page.getByRole('link', { name: 'Cancel' }).click()
  await expect(bookmark).toBeVisible()

  await page.goto('/setting')
  page.once('dialog', dialog => dialog.accept())
  await reset.click()
  await expect(page).toHaveURL('/')
  await page.reload()
  await page.goto('/setting')
  await expect(page.getByLabel('Catalog source')).toHaveValue('global')
  await expect(banner).toBeChecked()
  await page.getByLabel('Catalog source').selectOption({ label: 'Custom' })
  await save.click()
  await expect(page.getByRole('link', { name: 'X', exact: true })).toBeVisible()
  await expect(bookmark).toHaveCount(0)
})
