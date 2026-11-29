import { expect, test } from '@playwright/test'

test('AI connections is an independent settings tab, including on a direct visit', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await page.goto('/setting/about')
  const connections = page.getByRole('link', { name: 'AI connections', exact: true })
  await connections.click()
  await expect(page).toHaveURL('/setting/connections')
  await expect(connections).toHaveAttribute('aria-current', 'page')
  const panel = page.getByRole('region', { name: 'Organize bookmarks with AI' })
  await expect(panel.locator('button:visible')).toHaveText(['Copy prompt'])
  await expect(panel.getByRole('button', { name: 'Copy prompt', exact: true })).toBeInViewport()
  await page.getByRole('link', { name: 'About', exact: true }).click()
  await expect(connections).toBeVisible()

  await page.goto('/setting/connections')
  await expect(connections).toHaveAttribute('aria-current', 'page')
  await expect(page.getByRole('button', { name: 'Copy prompt', exact: true })).toBeVisible()
})

test('users can copy the personalization prompt manually when clipboard access fails', async ({ page, baseURL }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator.clipboard, 'writeText', {
      value: async () => { throw new DOMException('Clipboard access denied', 'NotAllowedError') },
    })
  })
  await page.goto('/setting/connections')
  const prompt = page.getByRole('textbox', { name: 'Copy the prompt manually' })
  await expect(prompt).toBeHidden()
  await page.getByRole('button', { name: 'Copy prompt', exact: true }).click()
  await expect(prompt).toBeVisible()
  const value = await prompt.inputValue()
  expect(value).toContain(baseURL)
  expect(value).toContain('list_bookmarks')
})

test('copying the prompt on the public site uses its homepage URL', async ({ page, baseURL }) => {
  const origin = 'https://c2tab.example'
  await page.route(`${origin}/**`, async (route) => {
    const { pathname, search } = new URL(route.request().url())
    const response = await route.fetch({ url: new URL(pathname + search, baseURL).href })
    await route.fulfill({ response })
  })
  let copied
  await page.exposeFunction('recordPrompt', (value) => {
    copied = value
  })
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: window.recordPrompt } })
  })
  await page.goto(`${origin}/setting/connections`)
  await page.getByRole('button', { name: 'Copy prompt', exact: true }).click()
  await expect(page.getByText('Copied', { exact: true })).toBeVisible()
  expect(copied).toContain(`${origin}/`)
  expect(copied).toContain('list_bookmarks')
})
