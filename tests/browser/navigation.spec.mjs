import { Buffer } from 'node:buffer'
import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'
import { failNextStorageWrite, readBrowserState, writeBrowserState } from './support/browser-state.mjs'

const viewports = [
  { name: 'desktop', width: 1440, height: 900, bookmarksPerRow: [6] },
  { name: 'small desktop', width: 1024, height: 768, bookmarksPerRow: [6] },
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
    const shell = await page.getByRole('main').boundingBox()
    expect(shell.width).toBe(Math.min(width, 1240))
    expect(shell.x).toBe((width - shell.width) / 2)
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

test('the home banner always shows and links open in the current tab', async ({ page, context }) => {
  await page.goto('/')
  await writeBrowserState(page, { settings: JSON.stringify({ showBanner: false, openInNewTab: true }) })
  await page.reload()
  const bookmark = page.getByRole('link', { name: 'X', exact: true })
  const banner = page.locator('.daily-bookmark')
  await expect(banner).toBeVisible()
  await expect(bookmark).toHaveAttribute('target', '_self')
  await expect(banner).toHaveAttribute('target', '_self')

  await page.getByRole('link', { name: 'Settings', exact: true }).click()
  await expect(page.getByRole('combobox', { name: 'Appearance', exact: true })).toBeVisible()
  await expect(page.getByText('Show the home banner', { exact: true })).toHaveCount(0)
  await expect(page.getByText('Open links in a new tab', { exact: true })).toHaveCount(0)
  await page.getByRole('link', { name: 'Back to home', exact: true }).click()
  await page.route('https://x.com/', route => route.fulfill({ contentType: 'text/html', body: '<title>X</title>' }))
  await bookmark.click()
  await expect(page).toHaveURL('https://x.com/')
  expect(context.pages()).toEqual([page])
})

for (const { name, width, height } of viewports.filter(viewport => viewport.name !== 'small desktop')) {
  test(`settings navigation keeps its position on ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.goto('/setting')
    const navigation = page.getByRole('navigation', { name: 'Settings pages' })
    const tabs = navigation.getByRole('link')
    await expect(tabs).toHaveText(['Preferences', 'Edit bookmarks', 'About'])
    await page.evaluate(async () => {
      await document.fonts.ready
    })
    const positions = () => tabs.evaluateAll(links => links.map((link) => {
      const { x, width } = link.getBoundingClientRect()
      return { x, width }
    }))
    const initial = await positions()

    for (const label of ['Edit bookmarks', 'About', 'Preferences']) {
      const tab = navigation.getByRole('link', { name: label, exact: true })
      await tab.click()
      await expect(tab).toHaveAttribute('aria-current', 'page')
      expect(await positions()).toEqual(initial)
    }
  })
}

test('preferences and applied bookmark edits persist without a separate save', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/setting')
  await expect(page.getByRole('button', { name: 'Save', exact: true })).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Cancel', exact: true })).toHaveCount(0)
  const appearance = page.getByRole('combobox', { name: 'Appearance', exact: true })
  await expect(appearance).toHaveValue('auto')
  await appearance.selectOption('dark')
  await page.getByRole('link', { name: 'Back to home', exact: true }).click()
  await expect(page).toHaveURL('/')

  await page.getByRole('link', { name: 'Settings', exact: true }).click()
  await expect(appearance).toHaveValue('dark')
  await page.getByRole('link', { name: 'Edit bookmarks', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Save', exact: true })).toHaveCount(0)
  const editBookmark = page.getByRole('button', { name: 'X', exact: true })
  await expect(editBookmark).toBeVisible()
  await page.getByRole('button', { name: 'Add group', exact: true }).click({ trial: true })
  await editBookmark.click()
  const editor = page.getByRole('dialog', { name: 'Edit bookmark' })
  await editor.getByPlaceholder('Name', { exact: true }).fill('Renamed X')
  await editor.getByRole('button', { name: 'Apply', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Renamed X', exact: true })).toBeVisible()

  await page.getByRole('link', { name: 'Back to home', exact: true }).click()
  await page.reload()
  await expect(page.getByRole('link', { name: 'Renamed X', exact: true })).toBeVisible()
})

test('bookmark editing rejects a URL that cannot be loaded again', async ({ page }) => {
  await page.goto('/setting/bookmarks')
  await page.getByRole('button', { name: 'X', exact: true }).click()
  const editor = page.getByRole('dialog', { name: 'Edit bookmark' })
  await editor.getByPlaceholder('Name', { exact: true }).fill('Custom X')
  const url = editor.getByPlaceholder('URL', { exact: true })
  const apply = editor.getByRole('button', { name: 'Apply', exact: true })
  await url.fill('https://')
  await apply.click()
  await expect(editor.getByText('Enter a valid web URL.', { exact: true })).toBeVisible()
  await expect(url).toHaveAttribute('aria-invalid', 'true')
  await url.fill('/users/me')
  await apply.click()
  await expect(editor.getByText('Enter a valid web URL.', { exact: true })).toBeVisible()

  await url.fill('example.com:8443/path')
  await apply.click()
  await expect(editor).toBeHidden()
  await page.getByRole('link', { name: 'Back to home', exact: true }).click()
  await expect(page).toHaveURL('/')
  await page.reload()
  await expect(page.getByRole('link', { name: 'Custom X', exact: true })).toHaveAttribute('href', 'https://example.com:8443/path')
})

test('visiting import and returning to the editor preserves the applied bookmark change', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('/')
  await page.getByRole('link', { name: 'Settings', exact: true }).click()
  await page.getByRole('link', { name: 'Edit bookmarks', exact: true }).click()
  await page.getByRole('button', { name: 'X', exact: true }).click()
  const edit = page.getByRole('dialog', { name: 'Edit bookmark' })
  await edit.getByPlaceholder('Name', { exact: true }).fill('Renamed X')
  await edit.getByRole('button', { name: 'Apply', exact: true }).click()

  const importLink = page.getByRole('link', { name: 'Import & organize' })
  await importLink.click()
  await expect(page).toHaveURL('/setting/bookmarks/import')
  await expect(page.getByRole('group', { name: 'Settings actions' })).toHaveCount(0)
  await page.getByRole('link', { name: 'Back to bookmarks' }).click()
  await expect(page).toHaveURL('/setting/bookmarks')
  await page.reload()
  await expect(page.getByRole('button', { name: 'Renamed X', exact: true })).toBeVisible()
})

test('a backup exported in an older tab includes the latest saved catalog and preferences', async ({ page, context }) => {
  await page.goto('/setting')
  const editor = await context.newPage()
  await editor.goto('/setting/bookmarks')
  await editor.getByRole('button', { name: 'X', exact: true }).click()
  const edit = editor.getByRole('dialog', { name: 'Edit bookmark' })
  await edit.getByPlaceholder('Name', { exact: true }).fill('Saved in another tab')
  await edit.getByRole('button', { name: 'Apply', exact: true }).click()
  await editor.getByRole('link', { name: 'Back to home', exact: true }).click()
  await expect(editor.getByRole('link', { name: 'Saved in another tab' })).toBeVisible()

  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export JSON' }).click()
  const data = JSON.parse(await readFile(await (await download).path(), 'utf8'))
  expect(data.settings.catalogSource).toBe('custom')
  expect(data.data.flatMap(category => category.groupList).flatMap(group => group.siteList))
    .toContainEqual(expect.objectContaining({ name: 'Saved in another tab' }))
})

for (const width of [639, 640]) {
  test(`a quick drag ${width === 640 ? 'reorders bookmarks' : 'leaves bookmarks in place'} at ${width}px`, async ({ page }) => {
    await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') })
    await page.setViewportSize({ width, height: 844 })
    await page.goto('/setting/bookmarks')
    const names = page.locator('.site-grid').first().getByRole('button').locator('.site-name')
    await expect(names).toHaveCount(6)
    const original = await names.allTextContents()
    const first = await names.nth(0).boundingBox()
    const second = await names.nth(1).boundingBox()
    const x = first.x + first.width / 2
    const y = first.y + first.height / 2
    await page.clock.pauseAt(new Date('2026-01-01T00:05:00Z'))
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x + 10, y)
    await page.clock.runFor(16)
    await page.mouse.move(second.x + second.width * 0.8, y, { steps: 5 })
    await page.clock.runFor(250)
    await page.mouse.up()
    await page.clock.resume()
    const expected = width === 640 ? [original[1], original[0], ...original.slice(2)] : original
    await expect(names).toHaveText(expected)
    if (width === 640) {
      await expect.poll(async () => {
        const { catalog } = await readBrowserState(page)
        return catalog && JSON.parse(catalog)[0].groupList[0].siteList.map(site => site.name)
      }).toEqual(expected)
    }
    await page.reload()
    await expect(names).toHaveText(expected)
  })
}

test.describe('mobile bookmark editing', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })

  test('touching a drag handle leaves text unselected and can reorder bookmarks', async ({ page, context, browserName }) => {
    test.skip(browserName !== 'chromium', 'Touch event injection uses the Chrome DevTools Protocol.')
    await page.goto('/setting/bookmarks')
    const bookmarks = page.locator('.site-grid').first().getByRole('button')
    await expect(bookmarks).toHaveCount(6)
    const names = bookmarks.locator('.site-name')
    const originalOrder = await names.allTextContents()
    const firstName = names.nth(0)
    const secondName = names.nth(1)
    await expect(firstName).toHaveCSS('user-select', 'none')

    const first = await firstName.boundingBox()
    const second = await secondName.boundingBox()
    const startX = Math.round(first.x + first.width * 0.45)
    const endX = Math.round(second.x + second.width * 0.75)
    const y = Math.round(first.y + first.height / 2)
    const touch = await context.newCDPSession(page)
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: startX, y }] })
    await page.waitForTimeout(700)
    expect(await page.evaluate(() => getSelection().toString())).toBe('')
    for (const progress of [0.06, 0.2, 0.4, 0.6, 0.8, 1]) {
      const x = Math.round(startX + (endX - startX) * progress)
      await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] })
      await page.waitForTimeout(45)
    }
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await expect(names).toHaveText([originalOrder[1], originalOrder[0], ...originalOrder.slice(2)])
  })

  test('bookmark dialog inputs keep a readable size on touch screens', async ({ page }) => {
    await page.goto('/setting/bookmarks')
    await page.getByRole('button', { name: 'X', exact: true }).tap()
    const editor = page.getByRole('dialog', { name: 'Edit bookmark' })
    for (const field of ['Name', 'URL', 'Icon URL (optional)']) {
      const input = editor.getByPlaceholder(field, { exact: true })
      await input.tap()
      await expect(input).toBeFocused()
      await expect(input).toHaveCSS('font-size', '16px')
    }
  })
})

test('changing the interface language keeps the international catalog', async ({ page }) => {
  await page.goto('/')
  const bookmarks = page.locator('.site-grid a')
  await expect(bookmarks.first()).toBeVisible()
  const internationalUrls = await bookmarks.evaluateAll(links => links.map(link => link.href))
  await page.getByRole('link', { name: 'Settings', exact: true }).click()
  await expect(page.getByLabel('Catalog source', { exact: true })).toHaveCount(0)
  await page.getByLabel('Interface language', { exact: true }).selectOption('zh-CN')
  await page.getByRole('link', { name: '返回首页', exact: true }).click()
  await expect(page.getByRole('link', { name: '设置', exact: true })).toBeVisible()
  expect(await bookmarks.evaluateAll(links => links.map(link => link.href))).toEqual(internationalUrls)
})

function savedBookmark(id, name) {
  return { id, name, url: `https://example.org/${id}`, favicon: '/svg/favicon.svg' }
}

async function exportBackup(page) {
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export JSON', exact: true }).click()
  return JSON.parse(await readFile(await (await download).path(), 'utf8'))
}

async function importBackup(page, backup) {
  await page.locator('input[type="file"]').setInputFiles({
    name: 'custom-catalog.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(backup)),
  })
}

test('version 2 browser writes and exports derive the source from the saved catalog', async ({ page }) => {
  await page.goto('/setting')
  await page.getByLabel('Theme palette').selectOption('VastOcean')
  const savedSettings = async () => JSON.parse((await readBrowserState(page)).settings)
  await expect.poll(savedSettings).toMatchObject({ theme: 'VastOcean', catalogSource: 'global' })
  expect(await exportBackup(page)).toMatchObject({ version: 2, data: null, settings: { catalogSource: 'global' } })

  const empty = { version: 2, data: [], settings: { theme: 'VastOcean', catalogSource: 'global' } }
  await importBackup(page, empty)
  await page.getByRole('dialog', { name: 'Restore backup?' }).getByRole('button', { name: 'Restore', exact: true }).click()
  await expect(page.getByRole('status')).toHaveText('Backup restored.')
  expect(await savedSettings()).toMatchObject({ theme: 'VastOcean', catalogSource: 'custom' })
  expect(await exportBackup(page)).toMatchObject({ ...empty, settings: { ...empty.settings, catalogSource: 'custom' } })
})

test('a valid JSON backup can be retried after the browser fails to save it', async ({ page }) => {
  await page.addInitScript(() => {
    const read = File.prototype.text
    File.prototype.text = async function () {
      await new Promise(resolve => setTimeout(resolve, 150))
      return read.call(this)
    }
  })
  await page.goto('/setting')
  const original = await exportBackup(page)
  const backup = {
    ...original,
    data: [{ id: 1, name: 'Restored', groupList: [] }],
    settings: { ...original.settings, catalogSource: 'custom', theme: 'VastOcean', defaultProvider: 'perplexity' },
  }
  const trigger = page.getByRole('button', { name: 'Import JSON', exact: true })
  await trigger.focus()
  const chooser = page.waitForEvent('filechooser')
  await page.keyboard.press('Enter')
  await (await chooser).setFiles({
    name: 'custom-catalog.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(backup)),
  })
  const dialog = page.getByRole('dialog', { name: 'Restore backup?' })
  await expect(dialog).toHaveAccessibleDescription(/0 total/)
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(trigger).toBeFocused()
  expect(original.settings.catalogSource).toBe('global')
  expect(await exportBackup(page)).toEqual(original)

  await failNextStorageWrite(page)
  await importBackup(page, backup)
  await page.getByRole('dialog', { name: 'Restore backup?' }).getByRole('button', { name: 'Restore', exact: true }).click()
  await expect(page.getByRole('status')).toHaveText('Your browser could not save the restored bookmarks and preferences.')
  await expect(dialog).toBeHidden()
  expect(await exportBackup(page)).toEqual(original)

  await importBackup(page, backup)
  await page.getByRole('dialog', { name: 'Restore backup?' }).getByRole('button', { name: 'Restore', exact: true }).click()
  await expect(page.getByRole('status')).toHaveText('Backup restored.')
  expect(await exportBackup(page)).toEqual(backup)
})

test('a current backup with invalid preferences is rejected', async ({ page }) => {
  await page.goto('/setting')
  const backup = await exportBackup(page)
  await importBackup(page, { ...backup, settings: { ...backup.settings, theme: 'unknown-theme' } })
  await expect(page.getByRole('status')).toHaveText('Choose a valid C2Tab JSON backup.')
  await importBackup(page, backup)
  await page.getByRole('dialog', { name: 'Restore backup?' }).getByRole('button', { name: 'Restore', exact: true }).click()
  await expect(page.getByRole('status')).toHaveText('Backup restored.')
})

test('import requires a version 2 JSON backup', async ({ page }) => {
  await page.goto('/setting')
  const { data, settings } = await exportBackup(page)
  await importBackup(page, { data: data ?? [], settings })
  await expect(page.getByRole('status')).toHaveText('Choose a valid C2Tab JSON backup.')
})

test('JSON export reports a failure to read the saved browser data', async ({ page }) => {
  await page.goto('/setting')
  const exportButton = page.getByRole('button', { name: 'Export JSON', exact: true })
  await expect(exportButton).toBeEnabled()
  await page.evaluate(() => {
    const read = IDBObjectStore.prototype.get
    IDBObjectStore.prototype.get = function (key) {
      const request = read.call(this, key)
      if (this.name === 'state' && this.transaction.db.name === 'c2tab' && key === 'current') {
        IDBObjectStore.prototype.get = read
        this.transaction.abort()
      }
      return request
    }
  })
  await exportButton.click()
  await expect(page.getByRole('status')).toHaveText('Your saved bookmarks and preferences could not be read.')
})

test('JSON export rejects a damaged stored catalog and preserves valid public bookmark IDs', async ({ page }) => {
  await page.goto('/setting')
  const exportFile = page.getByRole('button', { name: 'Export JSON', exact: true })
  const downloads = []
  page.on('download', download => downloads.push(download))
  await writeBrowserState(page, { catalog: 'null' })
  await exportFile.click()
  await expect(page.getByRole('status')).toHaveText('Your saved bookmarks and preferences could not be read.')
  expect(downloads).toHaveLength(0)

  const catalog = [{ id: 1, name: 'First', groupList: [] }, { id: 1, name: 'Second', groupList: [] }]
  await writeBrowserState(page, { catalog: JSON.stringify(catalog), settings: JSON.stringify({ theme: 'VastOcean' }) })
  const backup = await exportBackup(page)
  expect(backup.data).toEqual(catalog)
  expect(backup.settings.theme).toBe('VastOcean')
})

test('restoring an older backup preserves the saved catalog and its order', async ({ page }) => {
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
  await page.goto('/setting')
  await importBackup(page, { version: 2, data: categories, settings: { catalogSource: 'global' } })
  await page.getByRole('dialog', { name: 'Restore backup?' }).getByRole('button', { name: 'Restore', exact: true }).click()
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
  await page.reload()
  await expectSavedOrder()
})

test('restored bookmark URLs open consistently and survive renaming', async ({ page, context }) => {
  const storedUrl = 'http:docs.example.org/notes'
  const destination = 'http://docs.example.org/notes'
  const bookmark = { ...savedBookmark(3, 'Notes'), url: storedUrl }
  const catalog = [{ id: 1, name: 'Personal', groupList: [{ id: 2, name: 'Reading', siteList: [bookmark] }] }]
  const serveDestination = route => route.fulfill({ contentType: 'text/html', body: '<title>Destination</title>' })
  await context.route(destination, serveDestination)
  await context.route('https://chatgpt.com/**', serveDestination)

  await page.goto('/setting')
  await importBackup(page, { version: 2, data: catalog, settings: {} })
  await page.getByRole('dialog', { name: 'Restore backup?' }).getByRole('button', { name: 'Restore', exact: true }).click()
  await expect(page.getByRole('status')).toHaveText('Backup restored.')

  await page.goto('/')
  const link = page.getByRole('link', { name: 'Notes', exact: true })
  await expect(link).toHaveJSProperty('href', destination)
  await link.click()
  await expect(page).toHaveURL(destination)

  const search = page.getByRole('combobox', { name: 'Ask ChatGPT' })
  const result = page.getByRole('listbox').getByRole('option').filter({ hasText: 'Notes' })
  await page.goto('/')
  await search.fill('Explain @Not')
  await result.click()
  await search.press('Enter')
  await expect(page).toHaveURL(url => url.origin === 'https://chatgpt.com' && url.searchParams.get('q') === `Explain [Notes](${destination})`)

  await page.goto('/setting/bookmarks')
  await page.getByRole('button', { name: 'Notes', exact: true }).click()
  const editor = page.getByRole('dialog', { name: 'Edit bookmark' })
  await expect(editor.getByPlaceholder('URL', { exact: true })).toHaveValue(storedUrl)
  await editor.getByPlaceholder('Name', { exact: true }).fill('Release notes')
  await editor.getByRole('button', { name: 'Apply', exact: true }).click()
  await expect(editor).toBeHidden()
  await page.getByRole('link', { name: 'Back to home', exact: true }).click()
  await expect(page.getByRole('link', { name: 'Release notes', exact: true })).toHaveJSProperty('href', destination)
  await page.goto('/setting')
  expect((await exportBackup(page)).data[0].groupList[0].siteList[0]).toMatchObject({ name: 'Release notes', url: storedUrl })
})
