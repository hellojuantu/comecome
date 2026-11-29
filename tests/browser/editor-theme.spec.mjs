import { expect, test } from '@playwright/test'

function color(element, property) {
  return element.evaluate((node, property) => getComputedStyle(node).getPropertyValue(property), property)
}

for (const mode of ['light', 'dark']) {
  test(`bookmark editor controls stay neutral when the homepage palette changes in ${mode} mode`, async ({ page }) => {
    const editorColors = []
    const homeColors = []
    for (const palette of ['VastOcean', 'EndlessDesert']) {
      await page.goto('/setting')
      await page.getByLabel('Theme palette').selectOption(palette)
      await page.getByLabel('Appearance', { exact: true }).selectOption(mode)
      await page.getByRole('link', { name: 'Back to home', exact: true }).click()
      await expect(page).toHaveURL('/')
      await expect(page.getByText('Social', { exact: true })).toBeVisible()
      await expect(page.getByRole('button', { name: 'Social', exact: true })).toHaveCount(0)
      const link = page.getByRole('link', { name: 'X', exact: true })
      await link.hover()
      homeColors.push(await color(link, 'background-color'))

      await page.goto('/setting/bookmarks')
      const group = page.getByRole('button', { name: 'Social', exact: true })
      const bookmark = page.getByRole('button', { name: 'X', exact: true })
      const selected = page.getByRole('button', { name: 'Everyday', pressed: true })
      await bookmark.hover()
      const colors = await Promise.all([
        color(selected, 'background-color'),
        color(group, 'color'),
        color(group, 'background-color'),
        color(bookmark, 'border-top-color'),
        color(bookmark, 'background-color'),
      ])
      await bookmark.click()
      const dialog = page.getByRole('dialog', { name: 'Edit bookmark' })
      const apply = dialog.getByRole('button', { name: 'Apply' })
      const remove = dialog.getByRole('button', { name: 'Delete' })
      await expect(apply).toBeVisible()
      colors.push(await color(apply, 'color'), await color(apply, 'background-color'))
      expect(await color(remove, 'background-color')).not.toBe(await color(apply, 'background-color'))
      editorColors.push(colors)
    }
    expect(editorColors[0]).toEqual(editorColors[1])
    expect(homeColors[0]).not.toBe(homeColors[1])
  })
}
