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
    const importAction = page.getByRole('group', { name: 'Settings actions' }).getByRole('link', { name: 'Import & organize' })
    await expect(importAction).toBeVisible()
    expect(await appearance(importAction)).toEqual(resetAppearance)
    await importAction.hover()
    expect(await importAction.evaluate(element => getComputedStyle(element).color)).toBe(resetHover)
  })
}

test('restore and import keep their icons and align wrapped labels on a narrow screen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 })

  async function wrappedAction(path, role, name) {
    await page.goto(path)
    await page.addStyleTag({ content: 'html { font-size: 20px; }' })
    const footer = page.getByRole('group', { name: 'Settings actions' })
    const action = footer.getByRole(role, { name, exact: true })
    await expect(action).toBeInViewport({ ratio: 1 })
    const cancel = await footer.getByRole('link', { name: 'Cancel' }).boundingBox()
    const bounds = await action.boundingBox()
    expect(bounds.x + bounds.width).toBeLessThan(cancel.x)

    return action.evaluate((element) => {
      const glyph = element.querySelector('[aria-hidden="true"] > span')
      const icon = glyph.getBoundingClientRect()
      const text = document.createTreeWalker(element, NodeFilter.SHOW_TEXT, {
        acceptNode: node => node.textContent.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP,
      }).nextNode()
      const range = document.createRange()
      range.selectNodeContents(text)
      return {
        iconWidth: icon.width,
        iconHeight: icon.height,
        iconDrawn: getComputedStyle(glyph).maskImage !== 'none',
        labelOffsets: [...range.getClientRects()].map(line => line.left - icon.right),
      }
    })
  }

  const restore = await wrappedAction('/setting', 'button', 'Restore defaults')
  const importAction = await wrappedAction('/setting/bookmarks', 'link', 'Import & organize')
  expect(restore.labelOffsets).toHaveLength(2)
  expect(restore.labelOffsets[0]).toBe(restore.labelOffsets[1])
  expect(restore.iconWidth).toBeGreaterThan(0)
  expect(restore.iconWidth).toBe(restore.iconHeight)
  expect(restore.iconDrawn).toBe(true)
  expect(restore).toEqual(importAction)
})

for (const width of [1440, 320]) {
  test(`at ${width}px restore is left-aligned and both confirmation actions fit`, async ({ page }) => {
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
  const iconStyle = page.getByLabel('Link icons')
  await iconStyle.selectOption('Vivid')
  await save.click()
  await expect(page).toHaveURL('/')

  await page.goto('/setting')
  const reset = page.getByRole('button', { name: 'Restore defaults' })
  const dialog = page.getByRole('dialog', { name: 'Restore defaults' })
  await reset.focus()
  await expect(reset).toHaveCSS('outline-style', 'none')
  await expect(reset).toHaveCSS('text-decoration-line', 'underline')
  await page.keyboard.press('Enter')
  await expect(dialog).toBeVisible()
  await expect(dialog).toHaveAccessibleDescription('This deletes the custom catalog on this device and restores the default catalog source and preferences.')
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(reset).toBeFocused()
  await reset.click()
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(dialog).toBeHidden()
  await expect(page).toHaveURL('/setting')
  await page.reload()
  await expect(page.getByLabel('Catalog source')).toHaveValue('custom')
  await expect(iconStyle).toHaveValue('Vivid')
  await page.getByRole('link', { name: 'Cancel' }).click()
  await expect(bookmark).toBeVisible()

  await page.goto('/setting')
  await reset.click()
  await dialog.getByRole('button', { name: 'Restore', exact: true }).click()
  await expect(page).toHaveURL('/')
  await page.reload()
  await page.goto('/setting')
  await expect(page.getByLabel('Catalog source')).toHaveValue('global')
  await expect(iconStyle).toHaveValue('Plain')
  await page.getByLabel('Catalog source').selectOption({ label: 'Custom' })
  await save.click()
  await expect(page.getByRole('link', { name: 'X', exact: true })).toBeVisible()
  await expect(bookmark).toHaveCount(0)
})
