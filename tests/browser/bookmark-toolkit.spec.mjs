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
  return page.getByRole('button', { name: 'Apply to personal directory' }).click()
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
  await expect(page.getByRole('heading', { name: 'Changes to review (0)' })).toBeVisible()
  expect(await saved(page)).toEqual(catalog)

  await page.getByRole('button', { name: 'Preview local organization' }).click()
  await expect(page.getByText('Remove exact copy', { exact: true })).toBeVisible()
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
  await expect(page.getByText('My link · https://example.org/my')).toBeVisible()
  expect(sends).toBe(0)
  await page.getByRole('button', { name: 'Send and preview suggestions' }).click()
  await expect(page.getByText(/model could not produce a valid preview/)).toBeVisible()
  expect(await saved(page)).toEqual(privateCatalog)
  await page.getByRole('button', { name: 'Send and preview suggestions' }).click()
  await expect(page.getByRole('heading', { name: 'Changes to review (3)' })).toBeVisible()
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
  await expect(page.getByRole('button', { name: 'Apply to personal directory' })).toHaveCount(0)
  expect(await saved(page)).toEqual(archive)
})
