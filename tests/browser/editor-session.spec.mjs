import { expect, test } from '@playwright/test'
import { holdWrite } from './support/hold-write.mjs'

const editorPath = '/setting/bookmarks'

async function rename(page, from, to) {
  await page.getByRole('button', { name: from, exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Edit bookmark' })
  await dialog.getByPlaceholder('Name', { exact: true }).fill(to)
  await dialog.getByRole('button', { name: 'Apply' }).click()
  await expect(dialog).toBeHidden()
}

async function waitForQueuedSave(page) {
  await expect.poll(() => page.evaluate(async () =>
    (await navigator.locks.query()).pending.some(lock => lock.name === 'c2tab.catalog'),
  )).toBe(true)
}

test('a queued editor save stops further editing until the saved draft opens on home', async ({ page }) => {
  await page.goto(editorPath)
  await rename(page, 'X', 'Saved X')
  const bookmark = page.getByRole('button', { name: 'Saved X', exact: true })
  await bookmark.scrollIntoViewIfNeeded()
  const bounds = await bookmark.boundingBox()
  const release = await holdWrite(page, 'c2tab.catalog')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await waitForQueuedSave(page)
  await page.mouse.click(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2)
  await expect(page.getByRole('dialog', { name: 'Edit bookmark' })).toHaveCount(0)
  await release()
  await expect(page).toHaveURL('/')
  await page.reload()
  await expect(page.getByRole('link', { name: 'Saved X', exact: true })).toBeVisible()
})

for (const existing of [false, true]) {
  test(`an editor opened during a queued quick save preserves the ${existing ? 'personal' : 'default'} draft and the new bookmark`, async ({ page }) => {
    if (existing) {
      await page.addInitScript(() => {
        if (!localStorage.getItem('cache')) {
          localStorage.setItem('cache', JSON.stringify([
            { id: 1, name: 'Inbox', groupList: [] },
            { id: 2, name: 'Projects', groupList: [{ id: 3, name: 'Social', siteList: [{ id: 4, name: 'X', url: 'https://x.com/' }] }] },
          ]))
        }
      })
    }
    await page.goto(editorPath)
    await page.getByRole('link', { name: 'Back to home' }).click()
    const launcher = page.getByRole('search').getByRole('combobox', { name: 'Ask ChatGPT' })
    await launcher.fill('/add https://example.org/queued')
    await launcher.press('Enter')
    const dialog = page.getByRole('dialog', { name: 'Add bookmark' })
    await dialog.getByPlaceholder('Name', { exact: true }).fill('Queued link')
    const release = await holdWrite(page, 'c2tab.catalog')
    await dialog.getByRole('button', { name: 'Save' }).click()
    await waitForQueuedSave(page)
    await page.goBack()
    if (existing)
      await page.getByRole('button', { name: 'Projects', exact: true }).click()
    await expect(page.getByRole('button', { name: 'X', exact: true })).toBeVisible()
    await release()
    await expect.poll(() => page.evaluate(() => localStorage.getItem('cache'))).toContain('Queued link')
    await rename(page, 'X', 'Draft X')
    await page.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(page.getByText(/Reload before editing again/)).toBeVisible()
    await expect(page.getByRole('button', { name: 'Draft X', exact: true })).toBeVisible()
    await page.reload()
    if (existing)
      await page.getByRole('button', { name: 'Quick saves', exact: true }).click()
    await rename(page, 'Queued link', 'My link')
    await page.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(page).toHaveURL('/')
    if (existing)
      await page.getByRole('button', { name: 'Quick saves', exact: true }).click()
    await expect(page.getByRole('link', { name: 'My link' })).toHaveAttribute('href', 'https://example.org/queued')
  })
}

test('finishing a save after history navigation leaves the reopened editor in place', async ({ page }) => {
  await page.goto('/setting')
  await page.getByRole('link', { name: 'Edit bookmarks', exact: true }).click()
  await rename(page, 'X', 'First session')
  const release = await holdWrite(page, 'c2tab.catalog')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await waitForQueuedSave(page)
  await page.goBack()
  await expect(page).toHaveURL('/setting')
  await page.goForward()
  await expect(page).toHaveURL(editorPath)
  await rename(page, 'X', 'Second session')
  await release()
  await expect.poll(() => page.evaluate(() => localStorage.getItem('cache'))).toContain('First session')
  await expect(page.getByRole('button', { name: 'Second session', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText(/Reload before editing again/)).toBeVisible()
  await page.reload()
  await expect(page.getByRole('button', { name: 'First session', exact: true })).toBeVisible()
})

test('a failed editor save keeps the draft editable for retry', async ({ page }) => {
  await page.goto(editorPath)
  await rename(page, 'X', 'First edit')
  await page.evaluate(() => {
    const write = Storage.prototype.setItem
    Storage.prototype.setItem = function (key, value) {
      if (key === 'cache') {
        Storage.prototype.setItem = write
        throw new DOMException('Storage full', 'QuotaExceededError')
      }
      return write.call(this, key, value)
    }
  })
  const save = page.getByRole('button', { name: 'Save', exact: true })
  await save.click()
  await expect(page.getByText('This browser could not save your bookmarks.')).toBeVisible()
  await rename(page, 'First edit', 'Retry edit')
  await save.click()
  await expect(page).toHaveURL('/')
  await page.reload()
  await expect(page.getByRole('link', { name: 'Retry edit' })).toBeVisible()
})

test('deleting a category selects its previous neighbor or the first remaining category', async ({ page }) => {
  await page.addInitScript(() => {
    const categories = ['Everyday', 'Development', 'Design', 'Projects'].map((name, id) => ({ id, name, groupList: [] }))
    localStorage.setItem('cache', JSON.stringify(categories))
  })
  await page.goto(editorPath)
  const categories = page.getByRole('navigation', { name: 'Bookmark categories' })
  const selected = categories.getByRole('button', { pressed: true })

  async function deleteSelected() {
    await selected.click()
    await page.getByRole('dialog', { name: 'Edit category' }).getByRole('button', { name: 'Delete' }).click()
  }

  await categories.getByRole('button', { name: 'Projects' }).click()
  await deleteSelected()
  await expect(selected).toHaveText('Design')

  await categories.getByRole('button', { name: 'Development' }).click()
  await deleteSelected()
  await expect(selected).toHaveText('Everyday')
  await deleteSelected()
  await expect(selected).toHaveText('Design')
  await deleteSelected()
  await expect(categories.getByRole('button')).toHaveCount(1)
  await expect(categories.getByRole('button', { name: 'Add category' })).toBeVisible()
})
