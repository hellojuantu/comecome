import { Buffer } from 'node:buffer'
import { expect, test } from '@playwright/test'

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

async function openTools(page, seed = archive) {
  await page.addInitScript((catalog) => {
    if (!localStorage.getItem('cache'))
      localStorage.setItem('cache', JSON.stringify(catalog))
  }, seed)
  await page.goto('/tools/bookmarks')
  await expect(page.getByRole('heading', { name: 'Bookmark organizer', exact: true })).toBeVisible()
}

function saved(page) {
  return page.evaluate(() => JSON.parse(localStorage.getItem('cache')))
}
function upload(page) {
  return page.getByRole('region', { name: 'Bookmark organizer' }).locator('input[type=file]').setInputFiles({ name: 'Reading.html', mimeType: 'text/html', buffer: Buffer.from(html) })
}
function apply(page) {
  return page.getByRole('button', { name: 'Apply changes' }).click()
}

test('imports a browser export only after review, retaining nested folders, tags and link order', async ({ page }) => {
  const requests = []
  await page.route('https://example.org/export-image', (route) => {
    requests.push(route.request().url())
    return route.abort()
  })
  await openTools(page)
  await upload(page)
  await expect(page.getByText('Skipped 2 links without an HTTP or HTTPS address.')).toBeVisible()
  expect(await saved(page)).toEqual(archive)
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  await upload(page)
  await apply(page)
  const catalog = await saved(page)
  expect(catalog[0]).toEqual(archive[0])
  const groups = catalog[1].groupList
  expect(groups.map(g => g.name)).toEqual(['Unfiled', 'Toolbar', 'Toolbar › Reading & notes', 'Toolbar › Empty folder'])
  expect(groups[1].siteList).toHaveLength(2)
  expect(groups[1].siteList[0].tags).toEqual(['coding', 'projects'])
  expect(groups[2].siteList.map(s => s.name)).toEqual([...Array.from({ length: 8 }, (_, i) => `Page ${i}`), 'Separate fragment'])
  expect(groups[3].siteList).toEqual([])
  await page.reload()
  await upload(page)
  await expect(page.getByText('No new bookmarks or folders to import.')).toBeVisible()
  await page.getByRole('button', { name: 'Done', exact: true }).click()
  expect(await saved(page)).toEqual(catalog)

  await page.getByRole('button', { name: 'Organize bookmarks' }).click()
  await expect(page.getByRole('button', { name: 'Remove duplicate copies 1' })).toBeVisible()
  expect(await saved(page)).toEqual(catalog)
  await apply(page)
  const organized = await saved(page)
  const all = organized.flatMap(c => c.groupList.flatMap(g => g.siteList))
  expect(all.filter(s => s.url === 'https://github.com/')).toHaveLength(1)
  expect(all.find(s => s.url === 'https://github.com/')).toMatchObject({ id: groups[1].siteList[0].id, name: 'My GitHub' })
  expect(all.find(s => s.url === 'https://github.com/').tags).toEqual(expect.arrayContaining(['coding', 'projects']))
  expect(all.filter(s => s.url.includes('#'))).toHaveLength(9)
  expect(organized[0]).toEqual(archive[0])
  expect(requests).toEqual([])
})

test('model proposals use explicit send, exact displayed fields and a separate apply', async ({ page }) => {
  let sends = 0
  await page.route('**/api/c2tab/status', route => route.fulfill({ json: { provider: 'ollama' } }))
  await page.route('**/api/c2tab/model/organize', (route) => {
    sends++
    expect(route.request().headers()['x-c2tab-model-provider']).toBe('ollama')
    expect(route.request().postDataJSON()).toEqual({ bookmarks: [{ id: 0, title: 'My link', url: 'https://example.org/my' }] })
    return route.fulfill({ json: sends === 1 ? { groups: [] } : { groups: [{ name: 'Research', bookmarkIds: [0] }], titles: { 0: 'Example' }, tags: { 0: ['reading'] } } })
  })
  const privateCatalog = structuredClone(archive)
  privateCatalog[0].groupList[0].siteList[0].url = 'https://user:password@example.org/my?token=private#secret'
  await openTools(page, privateCatalog)
  await page.getByText('Organize with a model', { exact: true }).click()
  await expect(page.getByText('https://example.org/my', { exact: true })).toBeVisible()
  expect(sends).toBe(0)
  await page.getByRole('button', { name: 'Send and preview suggestions' }).click()
  await expect(page.getByText(/model could not produce a valid preview/)).toBeVisible()
  expect(await saved(page)).toEqual(privateCatalog)
  await page.getByRole('button', { name: 'Send and preview suggestions' }).click()
  await expect(page.getByText('3 proposed changes to your personal bookmarks.')).toBeVisible()
  expect(await saved(page)).toEqual(privateCatalog)
  await apply(page)
  const catalog = await saved(page)
  expect(catalog[0].groupList[1]).toMatchObject({ name: 'Research', siteList: [{ id: 3, name: 'Example', url: privateCatalog[0].groupList[0].siteList[0].url, tags: ['reading'] }] })
})

test('a catalog saved in another tab invalidates a pending import preview', async ({ page, context }) => {
  await openTools(page)
  await upload(page)
  const another = await context.newPage()
  await another.goto('/')
  await another.evaluate(() => localStorage.setItem('cache', '[]'))
  await apply(page)
  await expect(page.getByText('Bookmarks changed in another tab. Reload and preview again.')).toBeVisible()
  expect(await saved(page)).toEqual([])
})

test('a bookmark editor opened before an import cannot overwrite the imported catalog', async ({ page, context }) => {
  await openTools(page, archive)
  const editor = await context.newPage()
  await editor.goto('/setting/bookmarks')
  await expect(editor.getByRole('button', { name: 'My link', exact: true })).toBeVisible()

  await upload(page)
  await apply(page)
  const committed = await saved(page)
  expect(committed).not.toEqual(archive)

  await editor.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(editor.getByText('Another tab updated your bookmarks. Reload before editing again.')).toBeVisible()
  await expect(editor).toHaveURL('/setting/bookmarks')
  expect(await saved(page)).toEqual(committed)
})

test('an oversized export fails without importing a partial collection', async ({ page }) => {
  await openTools(page)
  const links = '<DT><A HREF="https://example.org/">Page</A>'.repeat(20001)
  await page.getByRole('region', { name: 'Bookmark organizer' }).locator('input[type=file]').setInputFiles({
    name: 'Too many.html',
    mimeType: 'text/html',
    buffer: Buffer.from(`<DL>${links}</DL>`),
  })
  await expect(page.getByText(/up to 20,000 links/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Apply changes' })).toHaveCount(0)
  expect(await saved(page)).toEqual(archive)
})

test('a new user can import into a personal directory without copying the built-in catalog', async ({ page }) => {
  await page.goto('/tools/bookmarks')
  await expect(page.getByRole('button', { name: 'Organize bookmarks' })).toHaveCount(0)
  await expect(page.getByText('Organize with a model')).toHaveCount(0)
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Import bookmarks' }).click()
  await (await chooser).setFiles({ name: 'Reading.html', mimeType: 'text/html', buffer: Buffer.from(html) })
  expect(await saved(page)).toBeNull()
  await apply(page)
  const catalog = await saved(page)
  expect(catalog.map(category => category.name)).toEqual(['Reading'])
  await expect(page.getByRole('button', { name: 'Organize bookmarks' })).toBeVisible()
})

for (const layout of [
  { name: 'desktop', width: 1280, height: 740 },
  { name: 'phone', width: 390, height: 844 },
  { name: 'small-phone', width: 320, height: 568 },
]) {
  for (const scheme of ['dark', 'light']) {
    test(`dense personal review on ${layout.name} in ${scheme} mode`, async ({ page }, testInfo) => {
      await page.setViewportSize({ width: layout.width, height: layout.height })
      await page.emulateMedia({ colorScheme: scheme })
      const albums = ['Field recordings', 'Jazz after dark', 'Late night radio', 'Piano studies', 'Acoustic sessions', 'Road trip favorites', 'Morning mix', 'City sounds']
      const sites = Array.from({ length: 71 }, (_, i) => ({
        id: i + 3,
        name: `${albums[i % albums.length]} · Vol. ${Math.floor(i / albums.length) + 1}`,
        url: `https://open.spotify.com/playlist/saved-${i}`,
      }))
      const duplicates = sites.slice(0, 3).map((site, i) => ({ ...site, id: 74 + i }))
      const seed = [{ id: 1, name: 'Library', groupList: [{ id: 2, name: 'Listening', siteList: [...sites, ...duplicates] }] }]
      await openTools(page, seed)
      await page.getByRole('button', { name: 'Organize bookmarks' }).click()
      const tags = page.getByRole('button', { name: 'Add tags 71' })
      await expect(page.getByText('145 proposed changes to your personal bookmarks.')).toBeVisible()
      for (const name of ['Remove duplicate copies 3', 'Move bookmarks 71', 'Add tags 71']) {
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
      await tags.click()
      const list = page.getByRole('region', { name: 'Bookmark organizer' }).getByRole('list')
      await expect(list.getByRole('listitem')).toHaveCount(6)
      await page.getByRole('button', { name: 'Next page' }).click()
      await list.locator('summary').first().click()
      await expect(list.getByText(sites[6].url)).toBeVisible()
      await page.getByRole('button', { name: 'Cancel', exact: true }).click()
      expect(await saved(page)).toEqual(seed)
    })
  }
}
