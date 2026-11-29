import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { startCompanion } from '../../companion/server.mjs'
import { readBrowserState, writeBrowserState } from './support/browser-state.mjs'

function catalog(name) {
  return [{
    id: 1,
    name: 'Research',
    groupList: [{ id: 2, name: 'Saved', siteList: [{ id: 3, name, url: 'https://example.org/' }] }],
  }]
}

async function savedCatalog(page) {
  return JSON.parse((await readBrowserState(page)).catalog)
}

test('local connections returns to About from the link and from a direct visit', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await page.goto('/setting/about')
  const connections = page.getByRole('link', { name: 'Local connections (beta)', exact: true })
  const back = page.getByRole('link', { name: 'Back to About', exact: true })
  await connections.click()
  await expect(page).toHaveURL('/setting/connections')
  await expect(back).toBeInViewport()
  await back.click()
  await expect(page).toHaveURL('/setting/about')
  await expect(connections).toBeVisible()

  await page.goto('/setting/connections')
  await back.click()
  await expect(page).toHaveURL('/setting/about')
  await expect(connections).toBeVisible()
})

test('sharing and applying an agent catalog each require an action', async ({ page }) => {
  const browserCatalog = catalog('My source')
  const agentCatalog = catalog('Agent source')
  const dir = await mkdtemp(join(tmpdir(), 'c2tab-browser-'))
  const server = await startCompanion({ file: join(dir, 'catalog.sqlite'), port: 0 })
  const origin = `http://127.0.0.1:${server.address().port}`
  const catalogURL = `${origin}/api/c2tab/catalog`
  const readShared = async () => (await page.request.get(catalogURL)).json()
  await page.addInitScript((initial) => {
    if (sessionStorage.getItem('catalog-seeded'))
      return
    sessionStorage.setItem('catalog-seeded', 'yes')
    localStorage.setItem('settings', JSON.stringify({ catalogSource: 'custom' }))
    localStorage.setItem('cache', JSON.stringify(initial))
  }, browserCatalog)
  try {
    await page.goto(`${origin}/setting/connections`)
    await expect(page.getByRole('heading', { name: 'Local connections' })).toBeVisible()
    expect((await readShared()).catalog).toBeNull()
    await page.getByRole('button', { name: 'Share custom catalog' }).click()
    await expect(page.getByRole('status')).toHaveText('The custom catalog is shared with the local companion.')
    const shared = await readShared()
    expect(shared.catalog).toEqual(browserCatalog)

    // A separate writer uses the same revision contract as an MCP client.
    const edit = await page.request.put(catalogURL, {
      headers: { 'Origin': origin, 'If-Match': shared.revision },
      data: { catalog: agentCatalog },
    })
    expect(edit.ok()).toBe(true)
    await page.getByRole('button', { name: 'Read shared catalog' }).click()
    await expect(page.getByText('Agent source')).toBeVisible()
    await expect(page.getByText(/replace your entire custom catalog/)).toBeVisible()
    page.once('dialog', dialog => dialog.dismiss())
    await page.getByRole('button', { name: 'Replace custom catalog' }).click()
    expect(await savedCatalog(page)).toEqual(browserCatalog)
    page.once('dialog', dialog => dialog.accept())
    await page.getByRole('button', { name: 'Replace custom catalog' }).click()
    await expect(page.getByRole('status')).toHaveText('Custom catalog updated.')
    expect(await savedCatalog(page)).toEqual(agentCatalog)

    page.once('dialog', dialog => dialog.accept())
    await page.getByRole('button', { name: 'Delete shared copy' }).click()
    await expect(page.getByRole('status')).toHaveText('Shared copy deleted.')
    expect((await readShared()).catalog).toBeNull()
    expect(await savedCatalog(page)).toEqual(agentCatalog)
  }
  finally {
    await new Promise(resolve => server.close(resolve))
    await rm(dir, { recursive: true, force: true })
  }
})

test('a static loopback preview offers setup and waits for a valid companion', async ({ page }) => {
  const requests = []
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname
    if (path.startsWith('/api/c2tab/'))
      requests.push(path)
  })
  const setup = page.getByText(/start the local companion/)
  await page.goto('/setting/connections')
  await expect(setup).toBeVisible()
  await expect(page.getByRole('button', { name: 'Read shared catalog' })).toHaveCount(0)
  expect(requests).toEqual(['/api/c2tab/status'])

  await page.route('**/api/c2tab/status', route => route.fulfill({ json: { provider: 'unexpected' } }))
  await page.reload()
  await expect(setup).toBeVisible()
  await expect(page.getByRole('button', { name: 'Share custom catalog' })).toHaveCount(0)
  expect(requests).toEqual(['/api/c2tab/status', '/api/c2tab/status'])
})

test('the public site does not probe for a local companion', async ({ page, baseURL }) => {
  let apiRequests = 0
  await page.route('https://c2tab.example/**', async (route) => {
    const url = new URL(route.request().url())
    if (url.pathname.startsWith('/api/c2tab/'))
      apiRequests++
    const response = await route.fetch({ url: new URL(url.pathname + url.search, baseURL).href })
    await route.fulfill({ response })
  })
  await page.goto('https://c2tab.example/setting/connections')
  await expect(page.getByRole('link', { name: 'Local setup guide' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Share custom catalog' })).toHaveCount(0)
  expect(apiRequests).toBe(0)
})

test('sharing follows catalog creation, edits and reset in another tab', async ({ page, context }) => {
  await page.route('**/api/c2tab/status', route => route.fulfill({ json: { provider: null } }))
  let shared = { revision: '0', catalog: null }
  const writes = []
  await page.route('**/api/c2tab/catalog', (route) => {
    const request = route.request()
    if (request.method() === 'PUT') {
      expect(request.headers()['if-match']).toEqual(shared.revision)
      writes.push(request.postDataJSON().catalog)
      shared = { revision: String(writes.length), catalog: writes.at(-1) }
    }
    return route.fulfill({ json: shared })
  })
  await page.goto('/setting/connections')
  const share = page.getByRole('button', { name: 'Share custom catalog' })
  await share.click()
  await expect(page.getByRole('status')).toHaveText('No custom catalog to share.')
  expect(writes).toEqual([])

  const editor = await context.newPage()
  await editor.goto('/')
  const launcher = editor.getByRole('search').getByRole('combobox', { name: 'Ask ChatGPT' })
  await launcher.fill('/add https://example.org/')
  await launcher.press('Enter')
  const add = editor.getByRole('dialog', { name: 'Add bookmark' })
  await add.getByPlaceholder('Name', { exact: true }).fill('First name')
  await add.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(editor.getByRole('link', { name: 'First name', exact: true })).toBeVisible()
  await share.click()
  await expect(page.getByRole('status')).toHaveText('The custom catalog is shared with the local companion.')
  expect(writes).toEqual([await savedCatalog(editor)])

  await editor.goto('/setting/bookmarks')
  await editor.getByRole('button', { name: 'First name', exact: true }).click()
  const edit = editor.getByRole('dialog', { name: 'Edit bookmark' })
  await edit.getByPlaceholder('Name', { exact: true }).fill('Latest name')
  await edit.getByRole('button', { name: 'Apply', exact: true }).click()
  await editor.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(editor.getByRole('link', { name: 'Latest name', exact: true })).toBeVisible()

  page.once('dialog', dialog => dialog.accept())
  await share.click()
  await expect(page.getByRole('status')).toHaveText('The custom catalog is shared with the local companion.')
  expect(writes).toHaveLength(2)
  expect(writes[1]).toEqual(await savedCatalog(editor))

  await editor.goto('/setting')
  await editor.getByRole('button', { name: 'Restore defaults' }).click()
  await editor.getByRole('dialog', { name: 'Restore defaults' }).getByRole('button', { name: 'Restore', exact: true }).click()
  await expect(editor).toHaveURL('/')
  page.once('dialog', dialog => dialog.accept())
  await share.click()
  await expect(page.getByRole('status')).toHaveText('No custom catalog to share.')
  expect(writes).toHaveLength(2)
})

test('invalid companion snapshots cannot be previewed or applied', async ({ page }) => {
  await page.route('**/api/c2tab/status', route => route.fulfill({ json: { provider: null } }))
  await page.goto('/')
  await writeBrowserState(page, { catalog: JSON.stringify(catalog('Browser source')) })
  await page.goto('/setting/connections')
  const read = page.getByRole('button', { name: 'Read shared catalog' })
  const status = page.getByRole('status')
  const responses = [
    { catalog: catalog('Invalid revision'), revision: '' },
    { catalog: [{ id: 1, name: 'Invalid catalog' }], revision: 'valid' },
    { catalog: null, revision: '0' },
  ]
  await page.route('**/api/c2tab/catalog', route => route.fulfill({
    json: route.request().method() === 'PUT' ? { revision: '1' } : responses.shift(),
  }))
  for (let i = 0; i < 2; i++) {
    await read.click()
    await expect(status).toHaveText('The local companion is unavailable. Check that it is running.')
    await expect(page.getByRole('button', { name: 'Replace custom catalog' })).toHaveCount(0)
  }
  await read.click()
  await expect(status).toHaveText('No catalog is shared yet.')
  await page.getByRole('button', { name: 'Share custom catalog' }).click()
  await expect(status).toHaveText('The local companion is unavailable. Check that it is running.')
  await expect(page.getByRole('button', { name: 'Replace custom catalog' })).toHaveCount(0)
})
