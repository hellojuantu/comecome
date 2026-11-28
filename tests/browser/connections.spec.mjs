import { expect, test } from '@playwright/test'

function catalog(name) {
  return [{
    id: 1,
    name: 'Research',
    groupList: [{ id: 2, name: 'Saved', siteList: [{ id: 3, name, url: 'https://example.org/' }] }],
  }]
}

test('sharing and applying an agent catalog each require an action', async ({ page }) => {
  const browserCatalog = catalog('My source')
  const agentCatalog = catalog('Agent source')
  let shared = { catalog: null, revision: 'r0' }
  const writes = []
  await page.addInitScript((initial) => {
    if (sessionStorage.getItem('catalog-seeded'))
      return
    sessionStorage.setItem('catalog-seeded', 'yes')
    localStorage.setItem('settings', JSON.stringify({ catalogSource: 'custom' }))
    localStorage.setItem('cache', JSON.stringify(initial))
  }, browserCatalog)
  await page.route('**/api/c2tab/status', route => route.fulfill({ json: { provider: null } }))
  await page.route('**/api/c2tab/catalog', async (route) => {
    if (route.request().method() === 'PUT') {
      writes.push(route.request().headers()['if-match'])
      shared = { catalog: route.request().postDataJSON().catalog, revision: 'r1' }
    }
    await route.fulfill({ json: shared })
  })

  await page.goto('/')
  await page.getByRole('link', { name: 'Tools', exact: true }).click()
  await page.getByRole('link', { name: 'Local connections', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Local connections' })).toBeVisible()
  expect(writes).toEqual([])

  await page.getByRole('button', { name: 'Share custom catalog' }).click()
  await expect(page.getByRole('status')).toHaveText('The custom catalog is shared with the local companion.')
  expect(shared.catalog).toEqual(browserCatalog)
  expect(writes).toEqual(['r0'])

  shared = { catalog: agentCatalog, revision: 'r2' }
  await page.getByRole('button', { name: 'Read shared catalog' }).click()
  await expect(page.getByText('Agent source')).toBeVisible()
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('cache')))).toEqual(browserCatalog)

  page.once('dialog', dialog => dialog.accept())
  await page.getByRole('button', { name: 'Replace custom catalog' }).click()
  await expect(page.getByRole('status')).toHaveText('Custom catalog updated.')
  await page.getByRole('link', { name: 'Back to home' }).click()
  await expect(page.getByRole('link', { name: 'Agent source', exact: true })).toBeVisible()
  expect(writes).toEqual(['r0'])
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
  await page.goto('https://c2tab.example/tools/connections')
  await expect(page.getByRole('link', { name: 'Local setup guide' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Share custom catalog' })).toHaveCount(0)
  expect(apiRequests).toBe(0)
})
