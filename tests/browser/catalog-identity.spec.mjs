import { Buffer } from 'node:buffer'
import { expect, test } from '@playwright/test'
import { readBrowserState, writeBrowserState } from './support/browser-state.mjs'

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
        favicon: '/svg/favicon.svg',
        bgColor: '#123456',
        tags: [name.toLowerCase()],
      })),
    }],
  }
}

const catalog = [category(20, 'Personal', [1, 2, 2, 3]), category(21, 'Work', [3, 2, 2, 1])]
const settings = { locale: 'en' }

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
  await writeBrowserState(page, { catalog: JSON.stringify(catalog), settings: JSON.stringify(settings) })
  await page.goto(path)
}

async function savedCatalog(page) {
  return JSON.parse((await readBrowserState(page)).catalog)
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
  await (await picker).setFiles({
    name: 'bookmarks.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ version: 2, data: catalog, settings })),
  })
  const dialog = page.getByRole('dialog', { name: 'Restore backup?' })
  await expect(dialog).toHaveAccessibleDescription(/8 total/)
  await dialog.getByRole('button', { name: 'Restore', exact: true }).click()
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
  await page.getByRole('link', { name: 'Back to home' }).click()
  await expect(page).toHaveURL('/')
  const expected = structuredClone(catalog)
  expected[1].groupList[0].siteList[2].name = 'Updated link'
  expect(await savedCatalog(page)).toEqual(expected)
})

test('dragging a category keeps it selected at its new position and saves the new order', async ({ page }) => {
  await page.clock.install()
  await openExistingCatalog(page, '/setting/bookmarks')
  const nav = page.getByRole('navigation', { name: 'Bookmark categories' })
  const selected = nav.getByRole('button', { name: 'Personal', exact: true })
  await expect(selected).toHaveAttribute('aria-pressed', 'true')
  const from = await selected.boundingBox()
  const to = await nav.getByRole('button', { name: 'Work', exact: true }).boundingBox()
  const y = from.y + from.height / 2
  await page.mouse.move(from.x + from.width / 2, y)
  await page.mouse.down()
  await page.clock.runFor(180)
  await page.mouse.move(to.x + to.width * 0.85, y, { steps: 8 })
  await page.clock.runFor(250)
  await page.mouse.up()

  await expect.poll(() => savedCatalog(page)).toEqual([catalog[1], catalog[0]])
  await expect(selected).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.site-grid .site-name')).toHaveText(catalog[0].groupList[0].siteList.map(site => site.name))
})
