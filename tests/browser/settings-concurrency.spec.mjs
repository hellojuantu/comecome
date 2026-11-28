import { expect, test } from '@playwright/test'

test('saving an older preferences form keeps newer changes to other fields', async ({ page, context }) => {
  const other = await context.newPage()
  await Promise.all([page.goto('/setting'), other.goto('/setting')])
  const theme = page.getByLabel('Theme palette')
  await theme.selectOption({ label: 'Vast Ocean' })
  await other.getByRole('switch', { name: 'Show the home banner' }).uncheck()

  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page).toHaveURL('/')
  await other.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(other).toHaveURL('/')

  await page.goto('/setting')
  await expect(theme).toHaveValue('VastOcean')
  await expect(page.getByRole('switch', { name: 'Show the home banner' })).not.toBeChecked()
})

test('a bookmark editor opened before a preference change preserves it when saving its catalog', async ({ page, context }) => {
  const editor = await context.newPage()
  await Promise.all([page.goto('/setting'), editor.goto('/setting/bookmarks')])
  const saveCatalog = editor.getByRole('button', { name: 'Save', exact: true })
  await expect(saveCatalog).toBeVisible()
  await page.getByLabel('Theme palette').selectOption({ label: 'Early Spring' })
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page).toHaveURL('/')

  await saveCatalog.click()
  await expect(editor).toHaveURL('/')
  await editor.goto('/setting')
  await expect(editor.getByLabel('Theme palette')).toHaveValue('EarlySpring')
  await expect(editor.getByLabel('Catalog source')).toHaveValue('custom')
})

test('two queued saves of different fields both survive reload', async ({ page, context }) => {
  const other = await context.newPage()
  const lockHolder = await context.newPage()
  await Promise.all([page.goto('/setting'), other.goto('/setting'), lockHolder.goto('/')])
  await page.getByLabel('Theme palette').selectOption({ label: 'Vast Ocean' })
  await other.getByRole('switch', { name: 'Show the home banner' }).uncheck()
  await lockHolder.evaluate(async () => {
    const acquired = Promise.withResolvers()
    const held = Promise.withResolvers()
    window.releaseSettingsWrites = held.resolve
    navigator.locks.request('c2tab.settings', () => {
      acquired.resolve()
      return held.promise
    })
    await acquired.promise
  })
  await Promise.all([page, other].map(tab => tab.getByRole('button', { name: 'Save', exact: true }).click()))
  await expect.poll(() => lockHolder.evaluate(async () => {
    const { pending } = await navigator.locks.query()
    return pending.filter(lock => lock.name === 'c2tab.settings').length
  })).toBe(2)
  await lockHolder.evaluate(() => window.releaseSettingsWrites())
  await Promise.all([page, other].map(tab => expect(tab).toHaveURL('/')))
  await page.goto('/setting')
  await expect(page.getByLabel('Theme palette')).toHaveValue('VastOcean')
  await expect(page.getByRole('switch', { name: 'Show the home banner' })).not.toBeChecked()
})

test('unavailable storage leaves the preference draft available to retry', async ({ page }) => {
  await page.goto('/setting')
  const theme = page.getByLabel('Theme palette')
  await theme.selectOption({ label: 'Vast Ocean' })
  await page.getByLabel('Catalog source').selectOption({ label: 'Custom' })
  await page.evaluate(() => {
    const write = Storage.prototype.setItem
    Storage.prototype.setItem = function (...args) {
      if (args[0] === 'settings') {
        Storage.prototype.setItem = write
        throw new DOMException('Storage full', 'QuotaExceededError')
      }
      return write.apply(this, args)
    }
  })
  const save = page.getByRole('button', { name: 'Save', exact: true })
  await save.click()
  await expect(page.getByText('Your browser could not save these preferences.')).toBeVisible()
  await expect(theme).toHaveValue('VastOcean')
  expect(await page.evaluate(() => localStorage.getItem('settings'))).toBeNull()
  expect(await page.evaluate(() => localStorage.getItem('cache'))).toBeNull()
  await save.click()
  await expect(page).toHaveURL('/')
  await page.goto('/setting')
  await expect(theme).toHaveValue('VastOcean')
  await expect(page.getByLabel('Catalog source')).toHaveValue('custom')
})
