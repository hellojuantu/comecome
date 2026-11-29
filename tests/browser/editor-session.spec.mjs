import { expect, test } from '@playwright/test'
import { failNextStorageWrite, holdWrite, readBrowserState, watchWrites, writeBrowserState } from './support/browser-state.mjs'

const editorPath = '/setting/bookmarks'

async function rename(page, from, to) {
  await page.getByRole('button', { name: from, exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Edit bookmark' })
  await dialog.getByPlaceholder('Name', { exact: true }).fill(to)
  await expect(dialog).toHaveCSS('opacity', '1')
  await dialog.getByRole('button', { name: 'Apply' }).click()
}

test('confirming a bookmark edit saves it once and keeps the editor open', async ({ page }) => {
  await page.goto(editorPath)
  await expect(page.getByRole('button', { name: 'X', exact: true })).toBeVisible()
  const release = await holdWrite(page)
  const writes = await watchWrites(page)
  try {
    await rename(page, 'X', 'Saved X')
    await expect.poll(writes).toBe(1)
  }
  finally {
    await release()
  }
  await expect(page).toHaveURL(editorPath)
  await expect.poll(async () => (await readBrowserState(page)).catalog).toContain('Saved X')
  expect(await writes()).toBe(1)
  await page.reload()
  await expect(page.getByRole('button', { name: 'Saved X', exact: true })).toBeVisible()
})

for (const existing of [false, true]) {
  test(`an editor opened during a queued quick save preserves the ${existing ? 'personal' : 'default'} draft and the new bookmark`, async ({ page }) => {
    if (existing) {
      await page.goto('/')
      await writeBrowserState(page, {
        catalog: JSON.stringify([
          { id: 1, name: 'Inbox', groupList: [] },
          { id: 2, name: 'Projects', groupList: [{ id: 3, name: 'Social', siteList: [{ id: 4, name: 'X', url: 'https://x.com/' }] }] },
        ]),
      })
    }
    await page.goto(editorPath)
    await page.getByRole('link', { name: 'Back to home' }).click()
    const launcher = page.getByRole('search').getByRole('combobox', { name: 'Ask ChatGPT' })
    await launcher.fill('/add https://example.org/queued')
    await launcher.press('Enter')
    const dialog = page.getByRole('dialog', { name: 'Add bookmark' })
    await dialog.getByPlaceholder('Name', { exact: true }).fill('Queued link')
    const release = await holdWrite(page)
    const writes = await watchWrites(page)
    await dialog.getByRole('button', { name: 'Save' }).click()
    await expect.poll(writes).toBe(1)
    await page.goBack()
    if (existing)
      await page.getByRole('button', { name: 'Projects', exact: true }).click()
    await expect(page.getByRole('button', { name: 'X', exact: true })).toBeVisible()
    await release()
    await expect.poll(async () => (await readBrowserState(page)).catalog).toContain('Queued link')
    await rename(page, 'X', 'Draft X')
    await expect(page.getByText(/Reload before editing again/)).toBeVisible()
    expect((await readBrowserState(page)).catalog).not.toContain('Draft X')
    await page.reload()
    if (existing)
      await page.getByRole('button', { name: 'Quick saves', exact: true }).click()
    await rename(page, 'Queued link', 'My link')
    await page.getByRole('link', { name: 'Back to home' }).click()
    await expect(page).toHaveURL('/')
    if (existing)
      await page.getByRole('button', { name: 'Quick saves', exact: true }).click()
    await expect(page.getByRole('link', { name: 'My link' })).toHaveAttribute('href', 'https://example.org/queued')
  })
}

test('finishing a save after history navigation leaves the reopened editor in place', async ({ page }) => {
  await page.goto('/setting')
  await page.getByRole('link', { name: 'Edit bookmarks', exact: true }).click()
  await expect(page.getByRole('button', { name: 'X', exact: true })).toBeVisible()
  const release = await holdWrite(page)
  const writes = await watchWrites(page)
  try {
    await rename(page, 'X', 'First session')
    await expect.poll(writes).toBe(1)
    await page.evaluate(() => history.back())
  }
  finally {
    await release()
  }
  await expect(page).toHaveURL('/setting')
  await page.goForward()
  await expect(page).toHaveURL(editorPath)
  await expect.poll(async () => (await readBrowserState(page)).catalog).toContain('First session')
  await page.reload()
  await expect(page.getByRole('button', { name: 'First session', exact: true })).toBeVisible()
})

test('an aborted editor write leaves the previous bookmark intact and a later edit can save', async ({ page }) => {
  await page.goto(editorPath)
  await failNextStorageWrite(page)
  await rename(page, 'X', 'First edit')
  await expect(page.getByText('This browser could not save your bookmarks.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'First edit', exact: true })).toHaveCount(0)
  expect((await readBrowserState(page)).catalog).toBeNull()
  await rename(page, 'X', 'Retry edit')
  await expect.poll(async () => (await readBrowserState(page)).catalog).toContain('Retry edit')
  await page.reload()
  await expect(page.getByRole('button', { name: 'Retry edit' })).toBeVisible()
})

test('deleting a category selects its previous neighbor or the first remaining category', async ({ page }) => {
  const catalog = ['Everyday', 'Development', 'Design', 'Projects'].map((name, id) => ({ id, name, groupList: [] }))
  await page.goto('/')
  await writeBrowserState(page, { catalog: JSON.stringify(catalog) })
  await page.goto(editorPath)
  const categories = page.getByRole('navigation', { name: 'Bookmark categories' })
  const selected = categories.getByRole('button', { pressed: true })
  const dialog = page.getByRole('dialog', { name: 'Edit category' })

  async function deleteSelected() {
    await selected.click()
    await expect(dialog).toHaveCSS('opacity', '1')
    await dialog.getByRole('button', { name: 'Delete' }).click()
    await expect(dialog).toBeHidden()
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
