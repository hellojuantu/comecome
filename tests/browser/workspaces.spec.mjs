import { expect, test } from '@playwright/test'

const path = '/tools/workspaces'

test('a local suggestion can be reviewed, edited, launched and deleted', async ({ page }) => {
  await page.goto(path)
  const create = page.getByRole('button', { name: 'New workspace' })
  const active = page.getByLabel('Active workspace')
  const save = page.getByRole('button', { name: 'Save workspace' })
  const intent = page.getByLabel('What are you working on?')

  await intent.fill('help me practise English')
  await page.getByRole('button', { name: 'Preview local starter' }).click()
  await expect(page.getByLabel('Workspace name')).toHaveValue('English practice')
  await page.getByRole('button', { name: 'Cancel' }).click()
  await expect(active).toHaveCount(0)
  await page.getByRole('button', { name: 'Preview local starter' }).click()
  await save.click()

  await create.click()
  await page.getByLabel('Workspace name').fill('Writing')
  const link = page.getByRole('group', { name: 'Link 1' })
  await link.getByLabel('Title').fill('Drafts')
  await link.getByLabel('URL').fill('javascript:alert(1)')
  await expect(save).toBeDisabled()
  await link.getByLabel('URL').fill('https://example.com/drafts')
  await save.click()
  await page.reload()
  await expect(active.locator('option:checked')).toHaveText('Writing')
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  await page.getByLabel('Workspace name').fill('Morning pages')
  await save.click()
  await active.selectOption({ label: 'English practice' })
  await page.reload()
  await expect(active.locator('option:checked')).toHaveText('English practice')

  // A browser can block every extra window. The original links stay usable.
  await page.evaluate(() => {
    window.open = (...args) => {
      (window.workspaceOpens ??= []).push(args)
      return null
    }
  })
  await page.getByRole('button', { name: 'Open all links' }).click()
  const workspace = page.getByRole('region', { name: 'Workspaces', exact: true })
  const urls = await workspace.getByRole('link').evaluateAll(links => links.map(item => item.href))
  expect(await page.evaluate(() => window.workspaceOpens)).toEqual(urls.map(url => [url, '_blank', 'noopener,noreferrer']))
  await expect(workspace.getByRole('status')).toContainText('individually')
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await page.getByRole('button', { name: 'Confirm deletion' }).click()
  await expect(active.locator('option:checked')).toHaveText('Morning pages')
  await expect(page.getByRole('link', { name: 'Drafts' })).toHaveAttribute('href', 'https://example.com/drafts')
})

test('sends only the requested intent, validates model links, then saves the reviewed draft', async ({ page }) => {
  await page.route('**/api/c2tab/status', route => route.fulfill({ json: { provider: 'openai' } }))
  const payloads = []
  await page.route('**/api/c2tab/model/workspace', (route) => {
    expect(route.request().headers()['x-c2tab-model-provider']).toBe('openai')
    payloads.push(route.request().postDataJSON())
    const url = payloads.length === 1 ? 'file:///tmp/private' : 'https://example.org/notes'
    return route.fulfill({ json: { name: 'Field notes', links: [{ title: 'Notebook', url }] } })
  })
  await page.goto(path)
  const workspace = page.getByRole('region', { name: 'Workspaces', exact: true })
  await expect(workspace.getByText(/shares the description above with OpenAI/)).toBeVisible()
  await page.getByLabel('What are you working on?').fill('Collect field notes')
  expect(payloads).toEqual([])
  const send = page.getByRole('button', { name: 'Send to my model' })
  await send.click()
  await expect(workspace.getByRole('status')).toContainText('invalid workspace')
  await expect(page.getByLabel('Active workspace')).toHaveCount(0)
  await send.click()
  expect(payloads).toEqual([{ prompt: 'Collect field notes' }, { prompt: 'Collect field notes' }])
  const name = page.getByLabel('Workspace name')
  await expect(name).toHaveValue('Field notes')
  expect(await page.evaluate(() => localStorage.getItem('c2tab.workspaces'))).toBeNull()
  await name.fill('Shared field notes')
  await page.getByRole('button', { name: 'Save workspace' }).click()
  await page.reload()
  await expect(page.getByLabel('Active workspace').locator('option:checked')).toHaveText('Shared field notes')
})

test('a changed model provider requires a fresh click after the notice updates', async ({ page }) => {
  let provider = 'ollama'
  const addressed = []
  await page.route('**/api/c2tab/status', route => route.fulfill({ json: { provider } }))
  await page.route('**/api/c2tab/model/workspace', (route) => {
    const selected = route.request().headers()['x-c2tab-model-provider']
    addressed.push(selected)
    if (selected !== provider)
      return route.fulfill({ status: 409, json: { error: 'The model changed.' } })
    return route.fulfill({ json: { name: 'Field notes', links: [{ title: 'Notes', url: 'https://example.org/' }] } })
  })

  await page.goto(path)
  await expect(page.getByText(/Ollama processes the description/)).toBeVisible()
  await page.getByLabel('What are you working on?').fill('Collect field notes')
  const send = page.getByRole('button', { name: 'Send to my model' })
  provider = 'openai'
  await send.click()
  await expect(page.getByRole('status')).toContainText('The model changed.')
  await expect(page.getByText(/shares the description above with OpenAI/)).toBeVisible()
  expect(addressed).toEqual(['ollama'])
  await send.click()
  await expect(page.getByLabel('Workspace name')).toHaveValue('Field notes')
  expect(addressed).toEqual(['ollama', 'openai'])
})

test('opens a real tab without a referring page or an opener', async ({ page, context }) => {
  await context.route('https://example.com/drafts', route => route.fulfill({ contentType: 'text/html', body: '<title>Drafts</title>' }))
  await page.goto(path)
  await page.getByRole('button', { name: 'New workspace' }).click()
  await page.getByLabel('Workspace name').fill('Writing')
  await page.getByLabel('Title', { exact: true }).fill('Drafts')
  await page.getByLabel('URL', { exact: true }).fill('https://example.com/drafts')
  await page.getByRole('button', { name: 'Save workspace' }).click()

  const newPage = context.waitForEvent('page')
  await page.getByRole('button', { name: 'Open all links' }).click()
  const opened = await newPage
  await expect(opened).toHaveTitle('Drafts')
  expect(await opened.evaluate(() => [window.opener, document.referrer])).toEqual([null, ''])
})
