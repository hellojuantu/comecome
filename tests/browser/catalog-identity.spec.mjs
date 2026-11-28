import { Buffer } from 'node:buffer'
import { expect, test } from '@playwright/test'

function category(id, name, siteIds) {
  return {
    id,
    name,
    groupList: [{
      id: 10,
      name: 'Reading',
      siteList: siteIds.map((id, index) => ({
        id,
        name: `${name} ${index + 1}`,
        url: `https://example.org/${name.toLowerCase()}/${index + 1}`,
        favicon: '/favicon.png',
        bgColor: '#123456',
        tags: [name.toLowerCase()],
      })),
    }],
  }
}

const catalog = [category(20, 'Personal', [1, 2, 2, 3]), category(21, 'Work', [3, 2, 2, 1])]
const settings = { catalogSource: 'custom', showBanner: false }

async function checkCategorySwitches(page) {
  const nav = page.getByRole('navigation', { name: 'Bookmark categories' })
  const links = page.locator('.site-grid').getByRole('link')
  for (const category of [catalog[0], catalog[1], catalog[0]]) {
    await nav.getByRole('button', { name: category.name, exact: true }).click()
    const sites = category.groupList[0].siteList
    await expect(links).toHaveCount(sites.length)
    await expect(links).toHaveText(sites.map(site => site.name))
    expect(await links.evaluateAll(nodes => nodes.map(node => node.href))).toEqual(sites.map(site => site.url))
  }
}

async function openExistingCatalog(page, path) {
  await page.goto('/')
  await page.evaluate(({ catalog, settings }) => {
    localStorage.setItem('cache', JSON.stringify(catalog))
    localStorage.setItem('settings', JSON.stringify(settings))
  }, { catalog, settings })
  await page.goto(path)
}

async function savedCatalog(page) {
  return page.evaluate(() => JSON.parse(localStorage.getItem('cache')))
}

test('switching categories preserves every link and its order in an existing catalog with duplicate IDs', async ({ page }) => {
  await openExistingCatalog(page, '/')
  await checkCategorySwitches(page)
  expect(await savedCatalog(page)).toEqual(catalog)
})

test('restoring a version 2 backup preserves duplicate IDs and displays the original links in order', async ({ page }) => {
  await page.goto('/setting')
  const picker = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Import JSON' }).click()
  page.once('dialog', dialog => dialog.accept())
  await (await picker).setFiles({
    name: 'bookmarks.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ version: 2, data: catalog, settings })),
  })
  await expect(page.getByRole('status')).toHaveText('Backup restored.')

  expect(await savedCatalog(page)).toEqual(catalog)
  await page.goto('/')
  await checkCategorySwitches(page)
})

test('editing a bookmark with a shared ID updates only the chosen entry', async ({ page }) => {
  await openExistingCatalog(page, '/setting/bookmarks')
  await page.getByRole('navigation', { name: 'Bookmark categories' }).getByRole('button', { name: 'Work' }).click()
  const sites = catalog[1].groupList[0].siteList
  await expect(page.locator('.site-grid .site-name')).toHaveText(sites.map(site => site.name))
  await page.getByRole('button', { name: 'Work 3', exact: true }).click()
  const editor = page.getByRole('dialog', { name: 'Edit bookmark' })
  await expect(editor.getByPlaceholder('URL', { exact: true })).toHaveValue(sites[2].url)
  await editor.getByPlaceholder('Name', { exact: true }).fill('Updated link')
  await editor.getByRole('button', { name: 'Apply' }).click()
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page).toHaveURL('/')
  const expected = structuredClone(catalog)
  expected[1].groupList[0].siteList[2].name = 'Updated link'
  expect(await savedCatalog(page)).toEqual(expected)
})
