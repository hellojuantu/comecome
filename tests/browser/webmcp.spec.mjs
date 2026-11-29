import { expect, test } from '@playwright/test'
import { failNextStorageWrite, readBrowserState, writeBrowserState } from './support/browser-state.mjs'

test.use({
  launchOptions: async ({ browserName, launchOptions }, use) => {
    await use(browserName === 'chromium'
      ? { ...launchOptions, args: [...(launchOptions.args ?? []), '--enable-experimental-web-platform-features'] }
      : launchOptions)
  },
})

const initial = [{
  id: 1,
  name: 'Work',
  groupList: [{
    id: 2,
    name: 'Inbox',
    siteList: [
      { id: 3, name: 'First', url: 'https://first.example/', tags: ['research'] },
      { id: 3, name: 'Second', url: 'https://second.example/' },
    ],
  }],
}]

async function ready(page) {
  await expect.poll(() => page.evaluate(async () => (await document.modelContext?.getTools())?.map(tool => tool.name).sort())).toEqual([
    'add_bookmark', 'delete_bookmarks', 'list_bookmarks', 'organize_bookmarks', 'search_bookmarks',
  ])
}

async function call(page, name, input = {}) {
  return page.evaluate(async ({ name, input }) => {
    const context = document.modelContext
    const tool = (await context.getTools()).find(tool => tool.name === name)
    return JSON.parse(await context.executeTool(tool, input))
  }, { name, input })
}

async function seed(page, catalog = initial) {
  await page.goto('/')
  await writeBrowserState(page, { catalog: JSON.stringify(catalog), settings: JSON.stringify({ locale: 'en' }) })
  await page.reload()
  await ready(page)
}

function addition(revision, title = 'New bookmark') {
  return { revision, title, url: 'new.example/path', categoryName: 'Work', groupName: 'Inbox' }
}

test.describe('native WebMCP', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'Native WebMCP requires the Chromium experimental API.')

  test('native browser tools read, search and persist a first custom bookmark', async ({ page }) => {
    await page.goto('/')
    await ready(page)
    const starter = await call(page, 'list_bookmarks')
    expect(starter.ok).toBe(true)
    expect(starter.catalog.map(category => category.enName)).toEqual(['Everyday', 'Development', 'Design'])
    expect(starter.revision).toMatch(/^[a-f0-9]{64}$/)
    expect((await readBrowserState(page)).catalog).toBeNull()
    const builtIn = await call(page, 'search_bookmarks', { query: 'https://chatgpt.com/' })
    expect(builtIn).toMatchObject({ ok: true, revision: starter.revision })
    expect(builtIn.matches.some(({ site }) => site.url === 'https://chatgpt.com/')).toBe(true)

    const added = await call(page, 'add_bookmark', addition(starter.revision))
    expect(added.ok).toBe(true)
    expect(added.revision).not.toBe(starter.revision)
    expect(added.catalog.slice(0, starter.catalog.length)).toEqual(starter.catalog)
    await expect(page.getByRole('link', { name: 'ChatGPT', exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Work', exact: true }).click()
    await expect(page.getByRole('link', { name: 'New bookmark', exact: true })).toHaveAttribute('href', 'https://new.example/path')
    const found = await call(page, 'search_bookmarks', { query: 'INBOX' })
    const work = added.catalog[starter.catalog.length]
    expect(found.matches).toEqual([{ position: { category: starter.catalog.length, group: 0, site: 0 }, site: work.groupList[0].siteList[0] }])

    await page.reload()
    await ready(page)
    await page.getByRole('button', { name: 'Work', exact: true }).click()
    await expect(page.getByRole('link', { name: 'New bookmark', exact: true })).toBeVisible()
    expect((await call(page, 'list_bookmarks')).catalog).toEqual(added.catalog)
  })

  test('the first tool write can move a default bookmark while keeping the full catalog', async ({ page }) => {
    await page.goto('/')
    await ready(page)
    const starter = await call(page, 'list_bookmarks')
    const search = await call(page, 'search_bookmarks', { query: 'https://www.cloudflare.com/' })
    expect(search.matches).toHaveLength(1)
    const [match] = search.matches
    const moved = await call(page, 'organize_bookmarks', {
      revision: search.revision, positions: [match.position], categoryName: 'Work', groupName: 'Cloud',
    })
    expect(moved.ok).toBe(true)
    expect(moved.revision).not.toBe(starter.revision)
    const urls = catalog => catalog.flatMap(category => category.groupList.flatMap(group => group.siteList.map(site => site.url))).sort()
    expect(urls(moved.catalog)).toEqual(urls(starter.catalog))
    expect(moved.catalog.at(-1).groupList[0].siteList).toEqual([match.site])
    await page.getByRole('button', { name: 'Work', exact: true }).click()
    await expect(page.getByRole('link', { name: 'Cloudflare', exact: true })).toHaveAttribute('href', new URL(match.site.url).href)
  })

  test('bookmark tools count Unicode characters at the title and category limits', async ({ page }) => {
    await seed(page)
    const { revision } = await call(page, 'list_bookmarks')
    const title = '😀'.repeat(512)
    const input = { ...addition(revision, title), categoryName: '🎵'.repeat(128) }
    for (const field of ['title', 'categoryName']) {
      const result = await call(page, 'add_bookmark', { ...input, [field]: `${input[field]}x` })
      expect(result.error.code).toBe('invalid-input')
    }
    const accepted = await call(page, 'add_bookmark', input)
    expect(accepted.ok).toBe(true)
    const found = await call(page, 'search_bookmarks', { query: title })
    expect(found.matches.map(match => match.site.name)).toEqual([title])
  })

  test('organizing uses positions despite duplicate IDs and preserves selected order', async ({ page }) => {
    await seed(page)
    const before = await call(page, 'list_bookmarks')
    const found = await call(page, 'search_bookmarks', { query: 'research' })
    expect(found.matches[0].position).toEqual({ category: 0, group: 0, site: 0 })
    const moved = await call(page, 'organize_bookmarks', {
      revision: before.revision,
      categoryName: 'Work',
      groupName: 'Reading',
      positions: [{ category: 0, group: 0, site: 1 }, { category: 0, group: 0, site: 0 }],
    })
    expect(moved.ok).toBe(true)
    expect(moved.catalog[0].groupList[0].siteList).toEqual([])
    expect(moved.catalog[0].groupList[1].siteList).toEqual([initial[0].groupList[0].siteList[1], initial[0].groupList[0].siteList[0]])
    await expect(page.getByRole('link', { name: 'First', exact: true })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Second', exact: true })).toBeVisible()
    await page.reload()
    await ready(page)
    expect((await call(page, 'list_bookmarks')).catalog).toEqual(moved.catalog)
  })

  test('deleting selected bookmarks keeps other entries with the same ID', async ({ page }) => {
    await seed(page)
    const before = await call(page, 'list_bookmarks')
    const added = await call(page, 'add_bookmark', addition(before.revision))
    const first = { category: 0, group: 0, site: 0 }
    const newBookmark = { category: 0, group: 0, site: 2 }
    const deleted = await call(page, 'delete_bookmarks', { revision: added.revision, positions: [first, newBookmark] })
    expect(deleted.ok).toBe(true)
    expect(deleted.revision).not.toBe(added.revision)
    const expected = structuredClone(initial)
    expected[0].groupList[0].siteList.shift()
    expect(deleted.catalog).toEqual(expected)
    await expect(page.getByRole('link', { name: 'First', exact: true })).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'New bookmark', exact: true })).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Second', exact: true })).toBeVisible()

    const stale = await call(page, 'delete_bookmarks', { revision: added.revision, positions: [first] })
    expect(stale.error.code).toBe('conflict')
    await page.reload()
    await ready(page)
    expect(await call(page, 'list_bookmarks')).toEqual(deleted)
  })

  test('the first write can delete a default bookmark and keeps all other defaults', async ({ page }) => {
    await page.goto('/')
    await ready(page)
    const { matches: [bookmark], revision } = await call(page, 'search_bookmarks', { query: 'https://chatgpt.com/' })
    const deleted = await call(page, 'delete_bookmarks', { revision, positions: [bookmark.position] })
    expect(deleted.ok).toBe(true)
    await expect(page.getByRole('link', { name: 'ChatGPT', exact: true })).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Claude', exact: true })).toBeVisible()
    expect((await call(page, 'search_bookmarks', { query: 'https://chatgpt.com/' })).matches).toEqual([])
    expect(JSON.parse((await readBrowserState(page)).catalog)).toEqual(deleted.catalog)
  })

  test('adding by the English name reuses the existing Everyday AI group', async ({ page }) => {
    await page.goto('/')
    await ready(page)
    const starter = await call(page, 'list_bookmarks')
    const added = await call(page, 'add_bookmark', { ...addition(starter.revision), categoryName: 'Everyday', groupName: 'AI' })
    expect(added.ok).toBe(true)
    expect(added.catalog.map(category => category.enName)).toEqual(starter.catalog.map(category => category.enName))
    const [match] = (await call(page, 'search_bookmarks', { query: 'https://new.example/path' })).matches
    expect(added.catalog[match.position.category].enName).toBe('Everyday')
    expect(added.catalog[match.position.category].groupList[match.position.group].enName).toBe('AI')
  })

  test('invalid or unsaved bookmark deletions leave the whole catalog intact', async ({ page }) => {
    await seed(page)
    const snapshot = await call(page, 'list_bookmarks')
    const first = { category: 0, group: 0, site: 0 }
    for (const positions of [[], [first, first], [first, { ...first, site: 99 }]]) {
      const invalid = await call(page, 'delete_bookmarks', { revision: snapshot.revision, positions })
      expect(invalid.error.code).toBe('invalid-input')
    }
    await failNextStorageWrite(page)
    const failed = await call(page, 'delete_bookmarks', { revision: snapshot.revision, positions: [first] })
    expect(failed.error.code).toBe('storage-unavailable')
    await expect(page.getByRole('link', { name: 'First', exact: true })).toBeVisible()
    expect(await call(page, 'list_bookmarks')).toEqual(snapshot)
  })

  test('tools report unreadable saved bookmarks as a storage error', async ({ page }) => {
    await seed(page)
    const { revision } = await call(page, 'list_bookmarks')
    await writeBrowserState(page, { settings: '{bad' })
    expect(await call(page, 'list_bookmarks')).toMatchObject({ ok: true, catalog: initial, revision })
    await writeBrowserState(page, { catalog: 'null' })
    const failed = { ok: false, error: { code: 'storage-unavailable' } }
    expect(await call(page, 'list_bookmarks')).toMatchObject(failed)
    expect(await call(page, 'search_bookmarks', { query: 'Work' })).toMatchObject(failed)
    expect(await call(page, 'add_bookmark', addition(revision))).toMatchObject(failed)
    expect((await readBrowserState(page)).catalog).toBe('null')
  })

  test('stale and concurrent revisions cannot overwrite another writer', async ({ page, context }) => {
    await seed(page)
    const snapshot = await call(page, 'list_bookmarks')
    const other = await context.newPage()
    await other.goto('/')
    await ready(other)
    const results = await Promise.all([
      call(page, 'add_bookmark', addition(snapshot.revision, 'Writer one')),
      call(other, 'add_bookmark', addition(snapshot.revision, 'Writer two')),
    ])
    expect(results.filter(result => result.ok)).toHaveLength(1)
    expect(results.find(result => !result.ok).error.code).toBe('conflict')
    expect((await call(page, 'add_bookmark', addition(snapshot.revision, 'Stale'))).error.code).toBe('conflict')
    expect((await call(page, 'list_bookmarks')).catalog[0].groupList[0].siteList).toHaveLength(3)
  })

  test('invalid URLs, invalid selections and ambiguous destinations do not modify bookmarks', async ({ page }) => {
    await seed(page)
    const snapshot = await call(page, 'list_bookmarks')
    const invalid = await call(page, 'add_bookmark', { ...addition(snapshot.revision), url: 'javascript:alert(1)' })
    expect(invalid.error.code).toBe('invalid-input')
    const duplicate = await call(page, 'organize_bookmarks', {
      revision: snapshot.revision,
      categoryName: 'Work',
      groupName: 'Reading',
      positions: [{ category: 0, group: 0, site: 0 }, { category: 0, group: 0, site: 0 }],
    })
    expect(duplicate.error.code).toBe('invalid-input')
    const missing = await call(page, 'organize_bookmarks', {
      revision: snapshot.revision, categoryName: 'Work', groupName: 'Reading', positions: [{ category: 0, group: 0, site: 99 }],
    })
    expect(missing.error.code).toBe('invalid-input')
    expect((await call(page, 'add_bookmark', { title: 'Missing fields' })).error.code).toBe('invalid-input')
    expect((await call(page, 'list_bookmarks')).catalog).toEqual(initial)

    const ambiguous = [...initial, { id: 9, name: 'Work', groupList: [] }]
    await writeBrowserState(page, { catalog: JSON.stringify(ambiguous) })
    const latest = await call(page, 'list_bookmarks')
    expect((await call(page, 'add_bookmark', addition(latest.revision))).error.code).toBe('invalid-input')
    expect((await call(page, 'list_bookmarks')).catalog).toEqual(ambiguous)
  })

  test('an AI write with an old revision cannot overwrite an automatically saved edit', async ({ page }) => {
    await seed(page)
    const snapshot = await call(page, 'list_bookmarks')
    await page.goto('/setting/bookmarks')
    await page.getByRole('button', { name: 'First', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: 'Edit bookmark', exact: true })
    await dialog.getByPlaceholder('Name', { exact: true }).fill('Edited title')
    await dialog.getByRole('button', { name: 'Apply', exact: true }).click()
    await expect.poll(async () => (await readBrowserState(page)).catalog).toContain('Edited title')
    await page.getByRole('link', { name: 'Back to home' }).click()
    const rejected = await call(page, 'add_bookmark', addition(snapshot.revision))
    expect(rejected.error.code).toBe('conflict')
    await expect(page.getByRole('link', { name: 'Edited title', exact: true })).toBeVisible()
    expect((await readBrowserState(page)).catalog).not.toContain('New bookmark')
  })

  test('a failed storage write reports failure and leaves the saved catalog intact', async ({ page }) => {
    await seed(page)
    const snapshot = await call(page, 'list_bookmarks')
    await failNextStorageWrite(page)
    const failed = await call(page, 'add_bookmark', addition(snapshot.revision))
    expect(failed.error.code).toBe('storage-unavailable')
    await expect(page.getByRole('link', { name: 'New bookmark', exact: true })).toHaveCount(0)
    expect((await call(page, 'list_bookmarks')).catalog).toEqual(initial)
  })
})

test('browsers without WebMCP keep the normal bookmark editor and storage', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(document, 'modelContext', { value: undefined }))
  await page.goto('/')
  await writeBrowserState(page, { catalog: JSON.stringify(initial), settings: JSON.stringify({ locale: 'en' }) })
  await page.reload()
  await expect(page.getByRole('link', { name: 'First', exact: true })).toBeVisible()
  await page.getByRole('link', { name: 'Settings', exact: true }).click()
  await page.getByRole('link', { name: 'Edit bookmarks', exact: true }).click()
  await expect(page.getByRole('button', { name: 'First', exact: true })).toBeVisible()
})
