import { Buffer } from 'node:buffer'
import { expect, test } from '@playwright/test'

const viewports = [
  { name: 'desktop', width: 1440, height: 900, bookmarksPerRow: [6] },
  { name: 'mobile', width: 390, height: 844, bookmarksPerRow: [3, 3] },
]

for (const { name, width, height, bookmarksPerRow } of viewports) {
  test(`${name} lays out ${bookmarksPerRow[0]} bookmarks per row`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.goto('/')

    const bookmarks = page.locator('.site-grid').first().getByRole('link')
    await expect(bookmarks).toHaveCount(6)

    const rows = await bookmarks.evaluateAll((links) => {
      const countsByTop = new Map()
      for (const link of links) {
        const top = Math.round(link.getBoundingClientRect().top)
        countsByTop.set(top, (countsByTop.get(top) ?? 0) + 1)
      }
      return [...countsByTop.values()]
    })
    expect(rows).toEqual(bookmarksPerRow)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
  })
}

test('X is first in the international Social group', async ({ page }) => {
  await page.goto('/')

  const social = page.locator('.group-row').filter({ has: page.getByText('Social', { exact: true }) })
  const bookmarks = social.getByRole('link')
  await expect(bookmarks).toHaveCount(6)
  await expect(bookmarks.first()).toHaveAccessibleName('X')
  await expect(bookmarks.first()).toHaveAttribute('href', 'https://x.com/')
  await expect(social.getByRole('link', { name: 'LinkedIn', exact: true })).toHaveCount(0)
})

test('preferences and bookmarks use the same save and cancel controls', async ({ page }) => {
  await page.goto('/setting')
  const actions = page.locator('.settings-actions')
  await expect(actions.getByRole('button', { name: 'Save settings', exact: true })).toBeVisible()
  const openInNewTab = page.getByRole('switch', { name: 'Open links in a new tab' })
  await expect(openInNewTab).toBeChecked()
  await openInNewTab.uncheck()
  await actions.getByRole('link', { name: 'Cancel', exact: true }).click()
  await expect(page).toHaveURL('/')

  await page.getByRole('link', { name: 'Settings', exact: true }).click()
  await expect(openInNewTab).toBeChecked()
  await page.getByRole('link', { name: 'Edit bookmarks', exact: true }).click()
  await expect(actions.getByRole('button', { name: 'Save bookmarks', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'X', exact: true }).click()
  const editor = page.getByRole('dialog', { name: 'Edit bookmark' })
  await editor.getByPlaceholder('Name', { exact: true }).fill('Draft X')
  await editor.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Draft X', exact: true })).toBeVisible()

  await actions.getByRole('link', { name: 'Cancel', exact: true }).click()
  await expect(page).toHaveURL('/')
  await expect(page.getByRole('link', { name: 'X', exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Draft X', exact: true })).toHaveCount(0)
})

async function selectCatalog(page, source) {
  await page.getByRole('link', { name: 'Settings', exact: true }).click()
  await page.getByLabel('Catalog source', { exact: true }).selectOption(source)
  await page.getByRole('button', { name: 'Save settings', exact: true }).click()
  await expect(page).toHaveURL('/')
}

function savedBookmark(id, name) {
  return { id, name, url: `https://example.org/${id}`, favicon: '/favicon.png' }
}

test('switching catalogs preserves saved custom bookmarks and their order', async ({ page }) => {
  const categories = [
    {
      id: 20,
      name: 'My bookmarks',
      groupList: [
        { id: 60, name: 'Pinned', siteList: [savedBookmark(30, 'Zulu'), savedBookmark(10, 'Alpha'), savedBookmark(20, 'Mike')] },
        { id: 40, name: 'Later', siteList: [savedBookmark(91, 'Reading list')] },
      ],
    },
    {
      id: 5,
      name: 'Archive',
      groupList: [{ id: 90, name: 'References', siteList: [savedBookmark(101, 'Guide')] }],
    },
  ]
  const backup = { version: 2, data: categories, settings: { catalogSource: 'custom' } }

  await page.goto('/setting')
  page.once('dialog', dialog => dialog.accept())
  await page.locator('input[type="file"]').setInputFiles({
    name: 'custom-catalog.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(backup)),
  })
  await expect(page.getByRole('status')).toHaveText('Backup restored.')
  await page.getByRole('link', { name: 'Back to home', exact: true }).click()

  const tabs = page.getByRole('navigation', { name: 'Bookmark categories' }).getByRole('button')
  async function expectSavedOrder() {
    await expect(tabs).toHaveText(categories.map(category => category.name))
    for (const [categoryIndex, category] of categories.entries()) {
      await tabs.nth(categoryIndex).click()
      await expect(page.locator('.group__header--all')).toHaveText(category.groupList.map(group => group.name))
      const bookmarks = category.groupList.flatMap(group => group.siteList)
      const links = page.locator('.site-grid').getByRole('link')
      await expect(links).toHaveCount(bookmarks.length)
      for (const [index, bookmark] of bookmarks.entries()) {
        await expect(links.nth(index)).toHaveAccessibleName(bookmark.name)
        await expect(links.nth(index)).toHaveAttribute('href', bookmark.url)
      }
    }
  }

  await expectSavedOrder()
  await selectCatalog(page, 'mainland')
  await expect(page.getByRole('link', { name: 'DeepSeek', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'My bookmarks', exact: true })).toHaveCount(0)

  await selectCatalog(page, 'global')
  await page.reload()
  await expect(page.getByRole('link', { name: 'ChatGPT', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'My bookmarks', exact: true })).toHaveCount(0)

  await selectCatalog(page, 'custom')
  await expectSavedOrder()
  await page.reload()
  await expectSavedOrder()
})
