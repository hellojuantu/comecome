import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { startCompanion } from '../../companion/server.mjs'

function catalog(name) {
  return [{
    id: 1,
    name: 'Research',
    groupList: [{ id: 2, name: 'Saved', siteList: [{ id: 3, name, url: 'https://example.org/' }] }],
  }]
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
    const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('cache')))
    page.once('dialog', dialog => dialog.dismiss())
    await page.getByRole('button', { name: 'Replace custom catalog' }).click()
    expect(await saved()).toEqual(browserCatalog)
    page.once('dialog', dialog => dialog.accept())
    await page.getByRole('button', { name: 'Replace custom catalog' }).click()
    await expect(page.getByRole('status')).toHaveText('Custom catalog updated.')
    expect(await saved()).toEqual(agentCatalog)

    page.once('dialog', dialog => dialog.accept())
    await page.getByRole('button', { name: 'Delete shared copy' }).click()
    await expect(page.getByRole('status')).toHaveText('Shared copy deleted.')
    expect((await readShared()).catalog).toBeNull()
    expect(await saved()).toEqual(agentCatalog)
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
