import { expect, test } from '@playwright/test'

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
