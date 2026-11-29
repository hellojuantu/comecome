import { expect, test } from '@playwright/test'
import { readBrowserState, writeBrowserState } from './support/browser-state.mjs'

test('retry opens the start page after a browser storage read fails', async ({ page }) => {
  await page.addInitScript(() => {
    const get = IDBObjectStore.prototype.get
    IDBObjectStore.prototype.get = function (key) {
      const request = get.call(this, key)
      if (this.transaction.db.name === 'c2tab' && key === 'current' && !sessionStorage.getItem('test-read-failed')) {
        sessionStorage.setItem('test-read-failed', 'true')
        request.addEventListener('success', () => this.transaction.abort(), { once: true })
      }
      return request
    }
  })

  await page.goto('/')
  await expect(page.getByRole('alert')).toContainText('Could not read the bookmarks and settings on this device.')
  await page.getByRole('button', { name: 'Retry', exact: true }).click()
  await expect(page.getByRole('link', { name: 'ChatGPT', exact: true })).toBeVisible()
})

test('a previous Drive receipt leaves local bookmarks and preferences available after an upgrade', async ({ page }) => {
  const catalog = JSON.stringify([{ id: 1, name: 'Projects', groupList: [{ id: 2, name: 'Notes', siteList: [{ id: 3, name: 'Field notes', url: 'https://example.org/notes' }] }] }])
  const settings = JSON.stringify({ catalogSource: 'custom', locale: 'en' })
  const receipt = { id: 'previous-file', etag: 'previous-version', digest: 'a'.repeat(64) }
  const driveRequests = []
  page.on('request', (request) => {
    if (/\/api\/drive\/|www\.googleapis\.com\/(upload\/)?drive\//.test(request.url()))
      driveRequests.push(request.url())
  })
  await page.goto('/privacy.html')
  await writeBrowserState(page, { catalog, settings, driveUsed: true, driveRevision: receipt })
  await page.goto('/')
  await expect(page.getByRole('link', { name: 'Field notes' })).toHaveAttribute('href', 'https://example.org/notes')
  await page.goto('/setting')
  await expect(page.getByRole('button', { name: 'Connect', exact: true })).toBeVisible()
  expect(await readBrowserState(page)).toMatchObject({ catalog, settings, driveRevision: receipt })
  expect(driveRequests).toEqual([])
})
