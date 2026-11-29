import { expect, test } from '@playwright/test'

test('mobile users can reach the AI assistant prompt from the homepage', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await page.goto('/')
  await page.getByRole('link', { name: 'Settings', exact: true }).click()
  await expect(page).toHaveURL('/setting')
  await expect(page.getByRole('link', { name: 'Preferences', exact: true })).toHaveAttribute('aria-current', 'page')
  await expect(page.getByRole('region', { name: 'AI assistant' }).getByRole('button', { name: 'Copy prompt' })).toBeVisible()
})

test('users can copy the personalization prompt manually when clipboard access fails', async ({ page, baseURL }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator.clipboard, 'writeText', {
      value: async () => { throw new DOMException('Clipboard access denied', 'NotAllowedError') },
    })
  })
  await page.goto('/setting')
  const prompt = page.getByRole('textbox', { name: 'Copy the prompt manually' })
  await expect(prompt).toBeHidden()
  await page.getByRole('button', { name: 'Copy prompt', exact: true }).click()
  await expect(prompt).toBeVisible()
  const value = await prompt.inputValue()
  expect(value.split('\n')).toEqual([
    'Follow the guide to organize bookmarks in the C2Tab tab I share.',
    `Setup: ${new URL('/agent-integrations/setup.md', baseURL).href}`,
  ])
})

test('changing the interface language changes only the prompt introduction', async ({ page, baseURL }) => {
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
  await page.goto(`${origin}/setting`)
  await page.getByRole('button', { name: 'Copy prompt', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Copied', exact: true })).toBeVisible()
  const setupUrl = `${origin}/agent-integrations/setup.md`
  const setupLine = `Setup: ${setupUrl}`
  expect(copied.split('\n')).toEqual(['Follow the guide to organize bookmarks in the C2Tab tab I share.', setupLine])

  await page.getByRole('combobox', { name: 'Interface language' }).selectOption('zh-CN')
  await page.getByRole('button', { name: /复制提示词|已复制/ }).click()
  await expect.poll(() => copied.split('\n')).toEqual(['请按说明整理我共享的 C2Tab 标签页中的书签。', setupLine])

  const guide = await page.evaluate(async url => (await fetch(url)).text(), setupUrl)
  expect(guide).toMatch(/^# Organize C2Tab bookmarks/)
  expect(guide).toContain('`list_bookmarks`')
})
