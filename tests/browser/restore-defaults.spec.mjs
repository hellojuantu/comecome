import { expect, test } from '@playwright/test'

for (const width of [320, 1440]) {
  test(`the restore and import actions share their visual treatment at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 700 })
    await page.goto('/setting')
    const reset = page.getByRole('button', { name: 'Restore defaults' })
    await expect(reset).toBeInViewport({ ratio: 1 })
    const back = page.getByRole('group', { name: 'Settings actions' }).getByRole('link', { name: 'Back', exact: true })
    await expect(back).toBeInViewport({ ratio: 1 })

    async function appearance(action) {
      return action.evaluate((element) => {
        const style = getComputedStyle(element)
        const icon = element.querySelector('[aria-hidden="true"]')
        const iconStyle = getComputedStyle(icon)
        return {
          appearance: style.appearance,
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
    const importAction = page.getByRole('link', { name: 'Import & organize' })
    await expect(importAction).toBeInViewport({ ratio: 1 })
    await expect(back).toBeInViewport({ ratio: 1 })
    expect(await appearance(importAction)).toEqual(resetAppearance)
    await importAction.hover()
    expect(await importAction.evaluate(element => getComputedStyle(element).color)).toBe(resetHover)
    await back.click()
    await expect(page).toHaveURL('/')
  })
}

test('the editor import action remains keyboard-accessible at large text size', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 })
  await page.goto('/setting/bookmarks')
  await page.addStyleTag({ content: 'html { font-size: 20px; }' })
  const importLink = page.getByRole('link', { name: 'Import & organize' })
  await importLink.focus()
  await expect(importLink).toBeInViewport({ ratio: 1 })
  await expect(importLink.locator('[aria-hidden="true"]')).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL('/setting/bookmarks/import')
})

for (const width of [1440, 320]) {
  test(`at ${width}px preferences expose one reset action and both confirmation choices fit`, async ({ page }) => {
    await page.setViewportSize({ width, height: 700 })
    await page.goto('/setting')
    const reset = page.getByRole('button', { name: 'Restore defaults' })
    await expect(reset).toHaveCount(1)
    await expect(page.getByRole('button', { name: 'Save', exact: true })).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Cancel', exact: true })).toHaveCount(0)
    await reset.scrollIntoViewIfNeeded()
    await expect(reset).toBeInViewport({ ratio: 1 })
    expect((await reset.boundingBox()).height).toBeGreaterThanOrEqual(44)
    await reset.click()
    const dialog = page.getByRole('dialog', { name: 'Restore defaults' })
    const dismiss = dialog.getByRole('button', { name: 'Cancel' })
    await expect(dismiss).toBeFocused()
    await expect(dismiss).toBeInViewport({ ratio: 1 })
    await expect(dialog.getByRole('button', { name: 'Restore', exact: true })).toBeInViewport({ ratio: 1 })
    await dismiss.click()
    await expect(dialog).toBeHidden()
  })
}

test.describe('touch confirmation', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 320, height: 568 } })

  test('both confirmation actions have a full-height tap target', async ({ page }) => {
    await page.goto('/setting')
    await page.getByRole('button', { name: 'Restore defaults' }).tap()
    const dialog = page.getByRole('dialog', { name: 'Restore defaults' })
    const cancel = dialog.getByRole('button', { name: 'Cancel' })
    for (const button of [cancel, dialog.getByRole('button', { name: 'Restore', exact: true })]) {
      await expect(button).toBeInViewport({ ratio: 1 })
      expect(await button.evaluate(element => element.offsetHeight)).toBeGreaterThanOrEqual(44)
    }
    await cancel.tap()
    await expect(dialog).toBeHidden()
  })
})

test('dismissing restore keeps the saved catalog and preferences, accepting resets both', async ({ page }) => {
  await page.goto('/setting/bookmarks')
  await page.getByRole('button', { name: 'X', exact: true }).click()
  const edit = page.getByRole('dialog', { name: 'Edit bookmark' })
  await edit.getByPlaceholder('Name', { exact: true }).fill('My X bookmark')
  await edit.getByRole('button', { name: 'Apply', exact: true }).click()
  await page.getByRole('link', { name: 'Back to home' }).click()
  const bookmark = page.getByRole('link', { name: 'My X bookmark', exact: true })
  await expect(bookmark).toBeVisible()

  await page.goto('/setting')
  const iconStyle = page.getByLabel('Link icons')
  await iconStyle.selectOption('Vivid')
  const reset = page.getByRole('button', { name: 'Restore defaults' })
  const dialog = page.getByRole('dialog', { name: 'Restore defaults' })
  await reset.focus()
  await expect(reset).toHaveCSS('outline-style', 'none')
  await expect(reset).toHaveCSS('text-decoration-line', 'underline')
  await page.keyboard.press('Enter')
  await expect(dialog).toBeVisible()
  await expect(dialog).toHaveAccessibleDescription('This replaces your bookmarks and preferences on this device with the defaults.')
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(reset).toBeFocused()
  await reset.click()
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(dialog).toBeHidden()
  await expect(page).toHaveURL('/setting')
  await page.reload()
  await expect(page.getByLabel('Catalog source')).toHaveCount(0)
  await expect(iconStyle).toHaveValue('Vivid')
  await page.getByRole('link', { name: 'Back to home', exact: true }).click()
  await expect(bookmark).toBeVisible()

  await page.goto('/setting')
  await reset.click()
  await dialog.getByRole('button', { name: 'Restore', exact: true }).click()
  await expect(page).toHaveURL('/')
  await page.reload()
  await page.goto('/setting')
  await expect(iconStyle).toHaveValue('Plain')
  await page.getByRole('link', { name: 'Back to home', exact: true }).click()
  await expect(page.getByRole('link', { name: 'X', exact: true })).toBeVisible()
  await expect(bookmark).toHaveCount(0)
})
