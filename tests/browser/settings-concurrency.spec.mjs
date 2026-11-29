import { expect, test } from '@playwright/test'
import { failNextStorageWrite, holdWrite, readBrowserState, watchWrites, writeBrowserState } from './support/browser-state.mjs'

test('changing a preference in an older tab keeps newer changes to other fields', async ({ page, context }) => {
  const other = await context.newPage()
  await Promise.all([page.goto('/setting'), other.goto('/setting')])
  const theme = page.getByLabel('Theme palette')
  await theme.selectOption({ label: 'Vast Ocean' })
  await other.getByLabel('Link icons').selectOption('Vivid')

  await expect.poll(async () => JSON.parse((await readBrowserState(other)).settings)).toMatchObject({ theme: 'VastOcean', iconStyle: 'Vivid' })

  await page.goto('/setting')
  await expect(theme).toHaveValue('VastOcean')
  await expect(page.getByLabel('Link icons')).toHaveValue('Vivid')
})

test('a bookmark editor opened before a preference change preserves it when saving its catalog', async ({ page, context }) => {
  const editor = await context.newPage()
  await Promise.all([page.goto('/setting'), editor.goto('/setting/bookmarks')])
  const bookmark = editor.getByRole('button', { name: 'X', exact: true })
  await expect(bookmark).toBeVisible()
  await page.getByLabel('Theme palette').selectOption({ label: 'Early Spring' })
  await expect.poll(async () => JSON.parse((await readBrowserState(page)).settings)?.theme).toBe('EarlySpring')

  await bookmark.click()
  const dialog = editor.getByRole('dialog', { name: 'Edit bookmark' })
  await dialog.getByPlaceholder('Name', { exact: true }).fill('Renamed X')
  await dialog.getByRole('button', { name: 'Apply', exact: true }).click()
  await editor.getByRole('link', { name: 'Preferences', exact: true }).click()
  await expect(editor.getByLabel('Theme palette')).toHaveValue('EarlySpring')
  await editor.getByRole('link', { name: 'Back to home', exact: true }).click()
  await expect(editor.getByRole('link', { name: 'Renamed X', exact: true })).toBeVisible()
})

test('two queued saves of different fields both survive reload', async ({ page, context }) => {
  const other = await context.newPage()
  const holder = await context.newPage()
  await Promise.all([page.goto('/setting'), other.goto('/setting'), holder.goto('/')])
  await expect(other.getByLabel('Link icons')).toBeVisible()
  const release = await holdWrite(holder)
  const [firstWrites, secondWrites] = await Promise.all([watchWrites(page), watchWrites(other)])
  await Promise.all([
    page.getByLabel('Theme palette').selectOption({ label: 'Vast Ocean' }),
    other.getByLabel('Link icons').selectOption('Vivid'),
  ])
  await Promise.all([expect.poll(firstWrites).toBe(1), expect.poll(secondWrites).toBe(1)])
  await release()
  await expect.poll(async () => JSON.parse((await readBrowserState(page)).settings)).toMatchObject({ theme: 'VastOcean', iconStyle: 'Vivid' })
  await page.goto('/setting')
  await expect(page.getByLabel('Theme palette')).toHaveValue('VastOcean')
  await expect(page.getByLabel('Link icons')).toHaveValue('Vivid')
})

test('saving a theme after a queued reset leaves the custom catalog deleted', async ({ page, context }) => {
  await page.goto('/setting')
  await writeBrowserState(page, { catalog: JSON.stringify([{ id: 1, name: 'Saved', groupList: [] }]) })

  const other = await context.newPage()
  const holder = await context.newPage()
  await Promise.all([page.goto('/setting'), other.goto('/setting'), holder.goto('/')])
  await expect(other.getByLabel('Link icons')).toBeVisible()
  const release = await holdWrite(holder)
  const [firstWrites, secondWrites] = await Promise.all([watchWrites(page), watchWrites(other)])
  await page.getByRole('button', { name: 'Restore defaults' }).click()
  await page.getByRole('dialog', { name: 'Restore defaults' }).getByRole('button', { name: 'Restore', exact: true }).click()
  await expect.poll(firstWrites).toBe(1)
  await other.getByLabel('Theme palette').selectOption({ label: 'Vast Ocean' })
  await expect.poll(secondWrites).toBe(1)
  await release()

  await expect.poll(async () => JSON.parse((await readBrowserState(other)).settings)?.theme).toBe('VastOcean')
  await other.goto('/setting')
  await expect(other.getByLabel('Theme palette')).toHaveValue('VastOcean')
  expect((await readBrowserState(other)).catalog).toBeNull()
})

test('a preference change preserves an explicitly empty bookmark catalog', async ({ page }) => {
  await page.goto('/setting')
  await writeBrowserState(page, { catalog: '[]' })
  await page.getByLabel('Theme palette').selectOption('VastOcean')
  await expect.poll(async () => JSON.parse((await readBrowserState(page)).settings)?.theme).toBe('VastOcean')
  await page.getByRole('link', { name: 'Back to home', exact: true }).click()
  await page.reload()
  await expect(page.getByRole('search')).toBeVisible()
  await expect(page.getByRole('link', { name: 'X', exact: true })).toHaveCount(0)
  expect((await readBrowserState(page)).catalog).toBe('[]')
})

test('a failed automatic preference write restores the saved value and allows another selection', async ({ page }) => {
  await page.goto('/setting')
  const theme = page.getByLabel('Theme palette')
  const original = await theme.inputValue()
  await failNextStorageWrite(page)
  await theme.selectOption({ label: 'Vast Ocean' })
  await expect(page.getByText('Your browser could not save these preferences.')).toBeVisible()
  await expect(theme).toHaveValue(original)
  expect(await readBrowserState(page)).toEqual({ catalog: null, settings: null })
  await theme.selectOption({ label: 'Vast Ocean' })
  await expect.poll(async () => JSON.parse((await readBrowserState(page)).settings)?.theme).toBe('VastOcean')
  await page.reload()
  await expect(theme).toHaveValue('VastOcean')
})

test('a failed pending change does not undo the next preference selected in the same tab', async ({ page, context }) => {
  const holder = await context.newPage()
  await Promise.all([page.goto('/setting'), holder.goto('/')])
  const theme = page.getByLabel('Theme palette')
  const original = await theme.inputValue()
  const icons = page.getByLabel('Link icons')
  const release = await holdWrite(holder)
  await failNextStorageWrite(page)
  await theme.selectOption('VastOcean')
  await icons.selectOption('Vivid')
  await release()

  await expect(page.getByText('Your browser could not save these preferences.')).toBeVisible()
  await expect(theme).toHaveValue(original)
  await expect.poll(async () => JSON.parse((await readBrowserState(page)).settings)?.iconStyle).toBe('Vivid')
  await page.reload()
  await expect(icons).toHaveValue('Vivid')
  await expect(theme).toHaveValue(original)
})

test('Quick Add keeps an unreadable catalog intact, and Restore defaults still repairs it', async ({ page }) => {
  await page.goto('/')
  await writeBrowserState(page, { catalog: 'broken' })
  const search = page.getByRole('search').getByRole('combobox', { name: 'Ask ChatGPT' })
  await search.fill('/add https://notes.example/new')
  await search.press('Enter')
  const modal = page.getByRole('dialog', { name: 'Add bookmark' })
  await modal.getByPlaceholder('Name', { exact: true }).fill('New note')
  await modal.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(modal.getByRole('alert')).toHaveText('Could not save. Try again.')
  expect((await readBrowserState(page)).catalog).toBe('broken')
  await page.goto('/setting')
  await page.getByRole('button', { name: 'Restore defaults' }).click()
  await page.getByRole('dialog', { name: 'Restore defaults' }).getByRole('button', { name: 'Restore', exact: true }).click()
  await expect.poll(async () => (await readBrowserState(page)).catalog).toBeNull()
})

test('a preference change leaves an unreadable custom catalog untouched', async ({ page }) => {
  await page.goto('/setting')
  await writeBrowserState(page, { catalog: 'broken' })
  await page.getByLabel('Theme palette').selectOption('VastOcean')
  await expect.poll(async () => JSON.parse((await readBrowserState(page)).settings).theme).toBe('VastOcean')
  expect((await readBrowserState(page)).catalog).toBe('broken')
})

test('a preference change preserves an unreadable preferences record', async ({ page }) => {
  await page.goto('/setting')
  await writeBrowserState(page, { settings: 'broken' })
  await page.getByLabel('Theme palette').selectOption('VastOcean')
  await expect(page.getByText('Your browser could not save these preferences.')).toBeVisible()
  expect((await readBrowserState(page)).settings).toBe('broken')
})
