import { Buffer } from 'node:buffer'
import { expect, test } from '@playwright/test'
import { createModel } from '../../companion/model.mjs'
import { failNextStorageWrite, holdWrite, readBrowserState, watchWrites, writeBrowserState } from './support/browser-state.mjs'

const archive = [{
  id: 1,
  name: 'Existing',
  groupList: [{
    id: 2,
    name: 'Personal',
    siteList: [
      { id: 3, name: 'My link', url: 'https://example.org/my' },
    ],
  }],
}]

const links = Array.from({ length: 8 }, (_, i) => `<DT><A HREF="https://example.org/${i}#part">Page ${i}</A>`).join('\n')
const html = `<!DOCTYPE NETSCAPE-Bookmark-file-1>
<TITLE>Bookmarks</TITLE><H1>Bookmarks</H1><img src="https://example.org/export-image">
<DL><p>
    <DT><H3 PERSONAL_TOOLBAR_FOLDER="true">Toolbar</H3>
    <DL><p>
        <DT><A HREF="https://github.com/" TAGS="coding,projects">My   GitHub</A>
        <DT><A HREF="https://github.com/" TAGS="coding,projects">My   GitHub</A>
        <DT><A HREF="file:///secret">Local file</A>
        <DT><A HREF="javascript:void(0)">Bookmarklet</A>
        <DT><H3>Reading &amp; notes</H3>
        <DD>My folder description
        <DL><p>
            ${links}
            <DT><A HREF="https://example.org/0#other">Separate fragment</A>
        </DL><p>
        <DT><H3>Empty folder</H3><DL><p></DL><p>
    </DL><p>
    <DT><A HREF="https://example.org/outside">Outside</A>
</DL><p>`

async function openImport(page, seed = archive) {
  if (seed !== null) {
    await page.goto('/')
    await writeBrowserState(page, { catalog: JSON.stringify(seed), settings: JSON.stringify({ catalogSource: 'custom' }) })
  }
  await page.goto('/setting/bookmarks/import')
  await expect(page.getByRole('heading', { name: 'Import bookmarks', exact: true })).toBeVisible()
}

async function saved(page) {
  return JSON.parse((await readBrowserState(page)).catalog)
}

async function setSavedLocale(page, locale) {
  const settings = JSON.parse((await readBrowserState(page)).settings)
  await writeBrowserState(page, { settings: JSON.stringify({ ...settings, locale }) })
}
function upload(page, filename = 'bookmarks_2026_11_27.html', content = html) {
  return page.getByRole('region', { name: 'Import bookmarks' }).locator('input[type=file]').setInputFiles({ name: filename, mimeType: 'text/html', buffer: Buffer.from(content) })
}
async function apply(page) {
  const button = page.getByRole('button', { name: 'Apply changes' })
  await button.click()
  await expect(button).toHaveCount(0)
}

test('imports a browser export only after review, retaining nested folders, tags and link order', async ({ page }) => {
  const requests = []
  await page.route('https://example.org/export-image', (route) => {
    requests.push(route.request().url())
    return route.abort()
  })
  await openImport(page)
  await upload(page)
  await expect(page.getByText('Skipped 2 links without a valid HTTP or HTTPS address.')).toBeVisible()
  expect(await saved(page)).toEqual(archive)
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  await upload(page)
  await apply(page)
  const catalog = await saved(page)
  expect(catalog[0]).toEqual(archive[0])
  const groups = catalog[1].groupList
  expect(groups.map(g => g.enName ?? g.name)).toEqual(['Unfiled', 'Toolbar', 'Toolbar › Reading & notes', 'Toolbar › Empty folder'])
  expect(groups[1].siteList).toHaveLength(2)
  expect(groups[1].siteList[0].tags).toEqual(['coding', 'projects'])
  expect(groups[2].siteList.map(s => s.name)).toEqual([...Array.from({ length: 8 }, (_, i) => `Page ${i}`), 'Separate fragment'])
  expect(groups[3].siteList).toEqual([])
  await setSavedLocale(page, 'zh-CN')
  await page.reload()
  await page.locator('input[type=file]').setInputFiles({
    name: 'bookmarks_2026_11_28.html',
    mimeType: 'text/html',
    buffer: Buffer.from(html),
  })
  await expect(page.getByText('没有要导入的新书签或文件夹。')).toBeVisible()
  await page.getByRole('button', { name: '完成', exact: true }).click()
  expect(await saved(page)).toEqual(catalog)
  await setSavedLocale(page, 'en')
  await page.reload()

  await page.getByRole('button', { name: 'Find duplicates' }).click()
  await expect(page.getByRole('button', { name: 'Remove duplicate copies 1' })).toBeVisible()
  expect(await saved(page)).toEqual(catalog)
  await apply(page)
  const organized = await saved(page)
  const all = organized.flatMap(c => c.groupList.flatMap(g => g.siteList))
  expect(all.filter(s => s.url === 'https://github.com/')).toHaveLength(1)
  expect(all.find(s => s.url === 'https://github.com/')).toMatchObject({ id: groups[1].siteList[0].id, name: 'My   GitHub' })
  expect(all.find(s => s.url === 'https://github.com/').tags).toEqual(expect.arrayContaining(['coding', 'projects']))
  expect(all.filter(s => s.url.includes('#'))).toHaveLength(9)
  expect(organized[0]).toEqual(archive[0])
  expect(requests).toEqual([])
})

test('reordered folders with the same displayed name keep their original bookmarks', async ({ page }) => {
  const flat = '<DT><H3>A › B</H3><DL><DT><A HREF="https://example.org/flat">Flat</A></DL>'
  const nested = '<DT><H3>A</H3><DL><DT><H3>B</H3><DL><DT><A HREF="https://example.org/nested">Nested</A></DL></DL>'
  const firstSibling = '<DT><H3>Reading</H3><DL><DT><A HREF="https://example.org/first">First</A></DL>'
  const secondSibling = '<DT><H3>Reading</H3><DL><DT><A HREF="https://example.org/second">Second</A><DT><A HREF="https://example.org/other">Other</A></DL>'
  const exportHtml = (...folders) => `<!DOCTYPE NETSCAPE-Bookmark-file-1><DL>${folders.join('')}</DL>`

  await openImport(page)
  await upload(page, 'original.html', exportHtml(flat, nested, firstSibling, secondSibling))
  await apply(page)
  const original = await saved(page)
  const groups = original[1].groupList
  expect(groups.map(group => [group.name, group.siteList.map(site => site.name)])).toEqual([
    ['A › B', ['Flat']],
    ['A', []],
    ['A › B', ['Nested']],
    ['Reading', ['First']],
    ['Reading', ['Second', 'Other']],
  ])

  const reorderedSecond = '<DT><H3>Reading</H3><DL><DT><A HREF="https://example.org/other">Other</A><DT><A HREF="https://example.org/second">Second</A></DL>'
  await upload(page, 'reordered.html', exportHtml(nested, flat, reorderedSecond, firstSibling))
  await expect(page.getByText('No new bookmarks or folders to import.')).toBeVisible({ timeout: 3000 })
  await page.getByRole('button', { name: 'Done', exact: true }).click()
  expect(await saved(page)).toEqual(original)

  const expandedNested = nested.replace('</DL>', '<DT><A HREF="https://example.org/new">New in B</A></DL>')
  await upload(page, 'expanded.html', exportHtml(expandedNested, flat, reorderedSecond, firstSibling))
  await page.getByRole('button', { name: 'Add bookmarks 1', exact: true }).click()
  await expect(page.getByText('New in B', { exact: true })).toBeVisible()
  expect(await saved(page)).toEqual(original)
  await apply(page)
  const updated = await saved(page)
  expect(updated[0]).toEqual(original[0])
  expect(updated[1].groupList.map(group => group.id)).toEqual(groups.map(group => group.id))
  expect(updated[1].groupList.filter(group => group.id !== groups[2].id)).toEqual(groups.filter(group => group.id !== groups[2].id))
  expect(updated[1].groupList[2].siteList).toEqual([...groups[2].siteList, expect.objectContaining({ name: 'New in B', url: 'https://example.org/new' })])
})

test('model proposals use explicit send, exact displayed fields and a separate apply', async ({ page }) => {
  let sends = 0
  await page.route('**/api/c2tab/status', route => route.fulfill({ json: { provider: 'ollama' } }))
  await page.route('**/api/c2tab/model/organize', (route) => {
    sends++
    expect(route.request().headers()['x-c2tab-model-provider']).toBe('ollama')
    expect(route.request().postDataJSON()).toEqual({ bookmarks: [{ id: 0, title: 'Saved https://example.org/my/$&', url: 'https://example.org/my/$&' }] })
    return route.fulfill({ json: sends === 1 ? { groups: [] } : { groups: [{ name: 'Research', bookmarkIds: [0], confidence: 1 }], titles: { 0: 'Example' }, tags: { 0: ['reading'] } } })
  })
  const privateCatalog = structuredClone(archive)
  const site = privateCatalog[0].groupList[0].siteList[0]
  site.url = 'https://user:password@example.org/my/$&?token=private#secret'
  site.name = `Saved ${site.url}`
  await openImport(page, privateCatalog)
  await page.getByText('Organize with a model', { exact: true }).click()
  await expect(page.getByText('Ollama on this device will receive the IDs, titles and cleaned URLs of the selected bookmarks.')).toBeVisible()
  await expect(page.getByText('Saved https://example.org/my/$&', { exact: true })).toBeVisible()
  await expect(page.getByText('https://example.org/my/$&', { exact: true })).toBeVisible()
  expect(sends).toBe(0)
  await page.getByRole('button', { name: 'Send and preview suggestions' }).click()
  await expect(page.getByText(/Could not get suggestions/)).toBeVisible()
  expect(await saved(page)).toEqual(privateCatalog)
  await page.getByRole('button', { name: 'Send and preview suggestions' }).click()
  await expect(page.getByText('3 proposed changes to your custom bookmarks.')).toBeVisible()
  expect(await saved(page)).toEqual(privateCatalog)
  await apply(page)
  const catalog = await saved(page)
  expect(catalog[0].groupList[1]).toMatchObject({ name: 'Research', siteList: [{ id: 3, name: 'Example', url: privateCatalog[0].groupList[0].siteList[0].url, tags: ['reading'] }] })
})

const longestTags = Array.from({ length: 8 }, (_, index) => String(index).repeat(64))
for (const { name, overrides, accepted } of [
  { name: 'at all field limits', overrides: {}, accepted: true },
  { name: 'with a missing selected bookmark', overrides: { groups: [] }, accepted: false },
  { name: 'with a repeated selected bookmark', overrides: { groups: [{ name: 'Reading', bookmarkIds: [0, 0] }] }, accepted: false },
  { name: 'with a 129-character group', overrides: { group: 'g'.repeat(129) }, accepted: false },
  { name: 'with a 513-character title', overrides: { title: 't'.repeat(513) }, accepted: false },
  { name: 'with nine tags', overrides: { tags: [...longestTags, 'extra'] }, accepted: false },
  { name: 'with a 65-character tag', overrides: { tags: ['a'.repeat(65)] }, accepted: false },
]) {
  test(`the companion and bookmark review agree on a proposal ${name}`, async ({ page }) => {
    const { group, title, tags } = { group: 'g'.repeat(128), title: 't'.repeat(512), tags: longestTags, ...overrides }
    const groups = overrides.groups ?? [{ name: group, bookmarkIds: [0] }]
    const providerDraft = { groups, edits: [{ id: 0, title, tags }] }
    const packet = { groups, titles: { 0: title }, tags: { 0: tags } }
    const model = createModel('openai', { OPENAI_MODEL: 'test-model', OPENAI_API_KEY: 'test-key' }, async () => Response.json({
      status: 'completed',
      output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(providerDraft) }] }],
    }))
    const result = model.organizeBookmarks({ bookmarks: [{ id: 0, title: 'My link', url: 'https://example.org/my' }] })
    if (accepted)
      expect(await result).toEqual(packet)
    else
      await expect(result).rejects.toMatchObject({ status: 502 })

    await page.route('**/api/c2tab/status', route => route.fulfill({ json: { provider: 'openai' } }))
    await page.route('**/api/c2tab/model/organize', route => route.fulfill({ json: packet }))
    await openImport(page)
    await page.getByText('Organize with a model', { exact: true }).click()
    await page.getByRole('button', { name: 'Send and preview suggestions' }).click()
    if (accepted) {
      await apply(page)
      const catalog = await saved(page)
      expect(catalog[0].groupList[1]).toMatchObject({ name: group, siteList: [{ name: title, tags }] })
    }
    else {
      await expect(page.getByText(/Could not get suggestions/)).toBeVisible()
      await expect(page.getByRole('button', { name: 'Apply changes' })).toHaveCount(0)
      expect(await saved(page)).toEqual(archive)
    }
  })
}

for (const { name, titleLength, urlLength, allowed } of [
  { name: 'at both limits', titleLength: 512, urlLength: 8192, allowed: true },
  { name: 'one character over the title limit', titleLength: 513, urlLength: 8192, allowed: false },
  { name: 'one character over the URL limit', titleLength: 512, urlLength: 8193, allowed: false },
]) {
  test(`model submission ${name}`, async ({ page }) => {
    const catalog = structuredClone(archive)
    const site = catalog[0].groupList[0].siteList[0]
    site.name = 't'.repeat(titleLength)
    site.url = 'https://example.org/'.padEnd(urlLength, 'a')
    await page.route('**/api/c2tab/status', route => route.fulfill({ json: { provider: 'ollama' } }))
    await openImport(page, catalog)
    await page.getByText('Organize with a model', { exact: true }).click()
    const send = page.getByRole('button', { name: 'Send and preview suggestions' })
    if (allowed) {
      await page.route('**/api/c2tab/model/organize', route => route.fulfill({ json: { groups: [{ name: 'Personal', bookmarkIds: [0] }] } }))
      await send.click()
      await expect(page.getByText('The model suggested no changes.')).toBeVisible()
    }
    else {
      await expect(send).toBeDisabled()
      await expect(page.getByText('Bookmark titles must be 1–512 characters and URLs up to 8,192 characters.')).toBeVisible()
    }
  })
}

test('the model batch picker sends only the chosen range after confirmation', async ({ page }) => {
  const sites = Array.from({ length: 53 }, (_, i) => ({ id: i + 3, name: `Item ${i + 1}`, url: `https://library.example/${i + 1}` }))
  const seed = [{ id: 1, name: 'Library', groupList: [{ id: 2, name: 'Reading', siteList: sites }] }]
  let sends = 0
  await page.route('**/api/c2tab/status', route => route.fulfill({ json: { provider: 'openai' } }))
  await page.route('**/api/c2tab/model/organize', (route) => {
    sends++
    expect(route.request().headers()['x-c2tab-model-provider']).toBe('openai')
    expect(route.request().postDataJSON().bookmarks).toEqual(sites.slice(50).map((site, i) => ({ id: i + 50, title: site.name, url: site.url })))
    return route.fulfill({ json: { groups: [{ name: 'Reading', bookmarkIds: [50, 51, 52] }] } })
  })
  await openImport(page, seed)
  await page.getByText('Organize with a model', { exact: true }).click()
  await expect(page.getByText('Your local service will send OpenAI the IDs, titles and cleaned URLs of the selected bookmarks.')).toBeVisible()
  await page.getByRole('combobox', { name: 'Bookmarks to send', exact: true }).selectOption({ label: '51–53' })
  await expect(page.getByText('Item 51', { exact: true })).toBeVisible()
  await expect(page.getByText('Item 50', { exact: true })).toHaveCount(0)
  expect(sends).toBe(0)
  await page.getByRole('button', { name: 'Send and preview suggestions' }).click()
  await expect(page.getByText('The model suggested no changes.')).toBeVisible()
  expect(sends).toBe(1)
  expect(await saved(page)).toEqual(seed)
})

test('model batches respect the UTF-8 request limit and send only confirmed entries', async ({ page }) => {
  const limit = 512 * 1024
  const bookmarks = Array.from({ length: 50 }, (_, id) => ({
    id,
    title: `${id} "研究"`.padEnd(512, '界\u001E\u001F'),
    url: `https://example.org/${id}/`.padEnd(8192, 'a'),
  }))
  const unsplit = JSON.stringify({ bookmarks })
  expect(unsplit.length).toBeLessThan(limit)
  expect(Buffer.byteLength(unsplit)).toBeGreaterThan(limit)
  const sites = bookmarks.map(({ id, title, url }) => ({ id: id + 3, name: title, url }))
  const seed = [{ id: 1, name: 'Library', groupList: [{ id: 2, name: 'Reading', siteList: sites }] }]
  const bodies = []
  await page.route('**/api/c2tab/status', route => route.fulfill({ json: { provider: 'ollama' } }))
  await page.route('**/api/c2tab/model/organize', (route) => {
    const body = route.request().postDataBuffer()
    bodies.push(body)
    const ids = JSON.parse(body.toString('utf8')).bookmarks.map(bookmark => bookmark.id)
    return route.fulfill({ json: { groups: [{ name: 'Reading', bookmarkIds: ids }] } })
  })
  await openImport(page, seed)
  await page.getByText('Organize with a model', { exact: true }).click()
  const picker = page.getByRole('combobox', { name: 'Bookmarks to send', exact: true })
  await expect(picker.getByRole('option')).toHaveText(['1–48', '49–50'])

  const selections = [
    { label: '49–50', expected: bookmarks.slice(48) },
    { label: '1–48', expected: bookmarks.slice(0, 48) },
  ]
  for (const [index, { label, expected }] of selections.entries()) {
    await picker.selectOption({ label })
    const entries = page.getByRole('region', { name: 'Import bookmarks' }).getByRole('listitem')
    await expect(entries).toHaveCount(expected.length)
    expect(await entries.locator('strong').allTextContents()).toEqual(expected.map(site => site.title))
    expect(await entries.locator('span').allTextContents()).toEqual(expected.map(site => site.url))
    expect(bodies).toHaveLength(index)
    await page.getByRole('button', { name: 'Send and preview suggestions' }).click()
    await expect(page.getByText('The model suggested no changes.')).toBeVisible()
    expect(bodies).toHaveLength(index + 1)
    expect(bodies[index].length).toBeLessThanOrEqual(limit)
    expect(JSON.parse(bodies[index].toString('utf8'))).toEqual({ bookmarks: expected })
    await page.getByRole('button', { name: 'Done', exact: true }).click()
  }
  expect(await saved(page)).toEqual(seed)
})

test('removing duplicates selects the remaining model batch without sending it', async ({ page }) => {
  const catalog = structuredClone(archive)
  const group = catalog[0].groupList[0]
  const bookmark = group.siteList[0]
  group.siteList = Array.from({ length: 51 }, (_, index) => ({ ...bookmark, id: index + 3 }))
  let sends = 0
  await page.route('**/api/c2tab/status', route => route.fulfill({ json: { provider: 'ollama' } }))
  await page.route('**/api/c2tab/model/organize', (route) => {
    sends++
    return route.abort()
  })
  await openImport(page, catalog)
  await page.getByText('Organize with a model', { exact: true }).click()
  const picker = page.getByRole('combobox', { name: 'Bookmarks to send', exact: true })
  await picker.selectOption({ label: '51–51' })
  await page.getByRole('button', { name: 'Find duplicates' }).click()
  await apply(page)
  await expect(picker).toHaveCount(0)
  const entries = page.getByRole('region', { name: 'Import bookmarks' }).getByRole('listitem')
  await expect(entries).toHaveCount(1)
  await expect(entries.getByText(bookmark.url, { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Send and preview suggestions' })).toBeEnabled()
  expect(sends).toBe(0)
})

for (const nextProvider of ['openai', null]) {
  test(`a model change reports the current recipient when the local service switches to ${nextProvider ?? 'no provider'}`, async ({ page }) => {
    const catalog = structuredClone(archive)
    const group = catalog[0].groupList[0]
    const bookmark = group.siteList[0]
    group.siteList = Array.from({ length: 51 }, (_, index) => ({ ...bookmark, id: index + 3 }))
    let provider = 'ollama'
    let sends = 0
    await page.route('**/api/c2tab/status', route => route.fulfill({ json: { provider } }))
    await page.route('**/api/c2tab/model/organize', (route) => {
      sends++
      expect(route.request().postDataJSON().bookmarks.map(bookmark => bookmark.id)).toEqual([50])
      provider = nextProvider
      return route.fulfill({ status: 409, json: { error: 'The model changed.' } })
    })
    await openImport(page, catalog)
    await page.getByText('Organize with a model', { exact: true }).click()
    await page.getByRole('combobox', { name: 'Bookmarks to send', exact: true }).selectOption({ label: '51–51' })
    const send = page.getByRole('button', { name: 'Send and preview suggestions' })
    await send.click()
    if (nextProvider) {
      await expect(send).toBeEnabled()
      await expect(page.getByText('Your local service will send OpenAI the IDs, titles and cleaned URLs of the selected bookmarks.')).toBeVisible()
      await expect(page.getByRole('status')).toHaveText('The model provider changed. Check which service will receive your bookmarks before sending again.')
    }
    else {
      await expect(send).toHaveCount(0)
      await expect(page.getByRole('status')).toHaveText('Model suggestions are unavailable. The selected bookmarks were not sent to a model.')
    }
    expect(sends).toBe(1)
    expect(await saved(page)).toEqual(catalog)
  })
}

test('a catalog saved in another tab invalidates a pending import preview', async ({ page, context }) => {
  await openImport(page)
  await upload(page)
  const another = await context.newPage()
  await another.goto('/')
  await writeBrowserState(another, { catalog: '[]' })
  await apply(page)
  await expect(page.getByText('Bookmarks changed in another tab. Reload and preview again.')).toBeVisible()
  expect(await saved(page)).toEqual([])
})

for (const [initialState, seed] of [['an existing catalog', archive], ['no saved catalog', null]]) {
  test(`two queued import previews cannot overwrite one another with ${initialState}`, async ({ page, context }) => {
    const other = await context.newPage()
    const tabs = [page, other]
    const names = ['First', 'Second']
    const urls = names.map(name => `https://example.org/${name.toLowerCase()}`)
    const button = tab => tab.getByRole('button', { name: 'Apply changes' })
    await openImport(page, seed)
    await openImport(other, null)
    for (const [i, tab] of tabs.entries())
      await upload(tab, `${names[i]}.html`, `<DL><DT><A HREF="${urls[i]}">${names[i]}</A></DL>`)
    expect(await saved(page)).toEqual(seed)

    const release = await holdWrite(page)
    try {
      const counts = await Promise.all(tabs.map(watchWrites))
      await Promise.all(tabs.map(tab => button(tab).click()))
      await Promise.all(counts.map(count => expect.poll(count).toBe(1)))
    }
    finally {
      await release()
    }
    await Promise.all(tabs.map(tab => expect(button(tab)).toHaveCount(0)))
    const statuses = await Promise.all(tabs.map(tab => tab.getByRole('status').innerText()))
    const success = 'Saved to your custom bookmarks.'
    expect([...statuses].sort()).toEqual(['Bookmarks changed in another tab. Reload and preview again.', success])
    const winner = statuses.indexOf(success)

    const observer = await context.newPage()
    await observer.goto('/')
    const link = observer.getByRole('link', { name: names[winner], exact: true })
    // Existing catalogs open at their first category. The import is in its own category.
    if (seed !== null)
      await observer.getByRole('button', { name: 'Imported bookmarks', exact: true }).click()
    await expect(link).toHaveAttribute('href', urls[winner])
    const catalog = await saved(observer)
    expect(catalog.slice(0, -1)).toEqual(seed ?? [])
    expect(catalog.at(-1).groupList).toEqual([
      expect.objectContaining({ siteList: [expect.objectContaining({ name: names[winner], url: urls[winner] })] }),
    ])
  })
}

test('an aborted save leaves catalog and preferences intact and the import ready to retry', async ({ page }) => {
  await openImport(page)
  await upload(page)
  const original = await readBrowserState(page)
  await failNextStorageWrite(page)
  await page.getByRole('button', { name: 'Apply changes' }).click()
  await expect(page.getByText('Your browser could not save the changes. Check the available storage.', { exact: true })).toBeVisible()
  expect(await readBrowserState(page)).toEqual(original)
  await apply(page)
  expect(await saved(page)).toHaveLength(2)
})

test('closing an import while its save is queued leaves saved data intact', async ({ page, context }) => {
  const holder = await context.newPage()
  await openImport(page)
  await holder.goto('/')
  await upload(page)
  const original = await readBrowserState(holder)
  const release = await holdWrite(holder)
  try {
    const count = await watchWrites(page)
    await page.getByRole('button', { name: 'Apply changes' }).click()
    await expect.poll(count).toBe(1)
    await page.close()
  }
  finally {
    await release()
  }
  expect(await readBrowserState(holder)).toEqual(original)
})

test('a bookmark editor opened before an import cannot overwrite the imported catalog', async ({ page, context }) => {
  await openImport(page, archive)
  const editor = await context.newPage()
  await editor.goto('/setting/bookmarks')
  await expect(editor.getByRole('button', { name: 'My link', exact: true })).toBeVisible()

  await upload(page)
  await apply(page)
  const committed = await saved(page)
  expect(committed).not.toEqual(archive)

  await editor.getByRole('button', { name: 'My link', exact: true }).click()
  const edit = editor.getByRole('dialog', { name: 'Edit bookmark' })
  await edit.getByPlaceholder('Name', { exact: true }).fill('Former catalog')
  await edit.getByRole('button', { name: 'Apply', exact: true }).click()
  await expect(editor.getByText('Bookmarks changed. Reload before editing again.')).toBeVisible()
  await expect(editor).toHaveURL('/setting/bookmarks')
  expect(await saved(page)).toEqual(committed)
})

test('an oversized export fails without importing a partial collection', async ({ page }) => {
  await openImport(page)
  const links = '<DT><A HREF="https://example.org/">Page</A>'.repeat(20001)
  await page.getByRole('region', { name: 'Import bookmarks' }).locator('input[type=file]').setInputFiles({
    name: 'Too many.html',
    mimeType: 'text/html',
    buffer: Buffer.from(`<DL>${links}</DL>`),
  })
  await expect(page.getByText(/up to 20,000 links/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Apply changes' })).toHaveCount(0)
  expect(await saved(page)).toEqual(archive)
})

test('a new user can import into custom bookmarks without copying the built-in catalog', async ({ page }) => {
  await page.goto('/setting/bookmarks/import')
  await expect(page.getByRole('button', { name: 'Find duplicates' })).toHaveCount(0)
  await expect(page.getByText('Organize with a model')).toHaveCount(0)
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Choose HTML file' }).click()
  await (await chooser).setFiles({ name: 'Reading.html', mimeType: 'text/html', buffer: Buffer.from(html) })
  expect(await saved(page)).toBeNull()
  await apply(page)
  const catalog = await saved(page)
  expect(catalog.map(category => category.enName)).toEqual(['Imported bookmarks'])
  await expect(page.getByRole('button', { name: 'Find duplicates' })).toBeVisible()
  await page.goto('/')
  const input = page.getByRole('search').locator('input[role="combobox"]')
  await input.fill('@separate')
  await expect(page.getByRole('listbox').getByRole('option', { name: /Separate fragment/ })).toBeVisible()
})

for (const layout of [
  { name: 'desktop', width: 1280, height: 740 },
  { name: 'phone', width: 390, height: 844 },
  { name: 'small-phone', width: 320, height: 568 },
]) {
  for (const scheme of ['dark', 'light']) {
    test(`150-link browser import on ${layout.name} in ${scheme} mode`, async ({ page }, testInfo) => {
      await page.setViewportSize({ width: layout.width, height: layout.height })
      await page.emulateMedia({ colorScheme: scheme })
      const importedLinks = Array.from({ length: 150 }, (_, index) =>
        `<DT><A HREF="https://library.example/articles/${index}">Reading list · Article ${index + 1}</A>`).join('')
      const content = `<!DOCTYPE NETSCAPE-Bookmark-file-1><DL><DT><H3>Reading list</H3><DL>${importedLinks}</DL></DL>`
      await openImport(page)
      await upload(page, 'bookmarks_2026_11_28.html', content)
      const additions = page.getByRole('button', { name: 'Add bookmarks 150' })
      await expect(page.getByText('151 proposed changes to your custom bookmarks.')).toBeVisible()
      for (const name of ['Create folders 1', 'Add bookmarks 150']) {
        const group = page.getByRole('button', { name })
        await expect(group).toHaveAttribute('aria-expanded', 'false')
        // A sticky footer can cover a button even when it lies inside the viewport.
        expect(await group.evaluate((button) => {
          const { left, top, width, height } = button.getBoundingClientRect()
          return top >= 0 && top + height <= window.innerHeight
            && button.contains(document.elementFromPoint(left + width / 2, top + height / 2))
        })).toBe(true)
      }
      await expect(page.getByRole('button', { name: 'Next page' })).toHaveCount(0)
      await expect(page.getByRole('button', { name: 'Apply changes' })).toBeInViewport({ ratio: 1 })
      await expect(page.getByRole('button', { name: 'Cancel', exact: true })).toBeInViewport({ ratio: 1 })
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
      const screenshot = testInfo.outputPath(`review-${layout.name}-${scheme}.png`)
      await page.screenshot({ path: screenshot })
      await testInfo.attach('review', { path: screenshot, contentType: 'image/png' })
      await additions.click()
      const list = page.getByRole('region', { name: 'Import bookmarks' }).getByRole('list')
      await expect(list.getByRole('listitem')).toHaveCount(6)
      const nextPage = page.getByRole('button', { name: 'Next page' })
      await page.keyboard.press('Tab')
      await nextPage.focus()
      await expect(nextPage).toBeFocused()
      await expect(nextPage).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
      await page.keyboard.press('Enter')
      await list.locator('summary').first().click()
      await expect(list.getByText('https://library.example/articles/6')).toBeVisible()
      await page.getByRole('button', { name: 'Cancel', exact: true }).click()
      expect(await saved(page)).toEqual(archive)
    })
  }
}
