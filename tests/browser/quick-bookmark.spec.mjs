import { expect, test } from '@playwright/test'

test('the home /add dialog validates and saves one bookmark without leaving the page', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const destination = 'https://quick-bookmark.example/notes'
  const requests = []
  page.on('request', request => requests.push(request.url()))
  await page.goto('/')

  const launcher = page.getByRole('search').getByRole('combobox', { name: 'Ask ChatGPT' })
  const editor = page.getByRole('dialog', { name: 'Add bookmark' })
  const name = editor.getByPlaceholder('Name', { exact: true })
  const url = editor.getByPlaceholder('URL', { exact: true })
  const save = editor.getByRole('button', { name: 'Save', exact: true })
  const saved = page.getByRole('link', { name: 'Project notes', exact: true })

  await launcher.fill(`/add ${destination}`)
  await launcher.press('Enter')
  await expect(url).toHaveValue(destination)
  await expect(name).toBeFocused()
  await name.fill('Unsaved bookmark')
  await editor.getByRole('button', { name: 'Cancel', exact: true }).click()
  await expect(editor).toBeHidden()
  await expect(page.getByRole('link', { name: 'Unsaved bookmark' })).toHaveCount(0)

  await launcher.fill('/add')
  await launcher.press('Enter')
  await expect(name).toHaveValue('')
  await expect(url).toHaveValue('')
  await save.click()
  await expect(editor.getByRole('alert')).toHaveText('Enter a name.')
  await name.fill('Project notes')
  await url.fill('/relative')
  await url.press('Enter')
  await expect(editor.getByRole('alert')).toHaveText('Enter a valid web URL.')
  await url.fill(destination)
  expect(requests.some(address => address.includes('quick-bookmark.example'))).toBe(false)
  await save.dblclick()
  await expect(editor).toBeHidden()
  await expect(page).toHaveURL(/\/$/)
  await expect(saved).toHaveAttribute('href', destination)
  await page.reload()
  await expect(saved).toHaveAttribute('href', destination)
})
