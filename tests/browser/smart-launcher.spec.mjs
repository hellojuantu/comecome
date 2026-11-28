import { expect, test } from '@playwright/test'

const hosts = /https:\/\/(?:www\.google\.com|www\.bing\.com|github\.com|www\.perplexity\.ai|chatgpt\.com|claude\.ai|project\.example)\//

async function launch({ page, context }, preferences = {}) {
  await page.addInitScript((settings) => {
    localStorage.setItem('settings', JSON.stringify(settings))
    localStorage.setItem('cache', JSON.stringify([{
      id: 1,
      name: 'Work',
      groupList: [{
        id: 2,
        name: 'Projects',
        siteList: [
          { id: 3, name: 'Private Atlas', url: 'https://project.example/atlas' },
          { id: 4, name: 'Vercel', url: 'https://vercel.com/' },
        ],
      }],
    }]))
  }, { locale: 'en', search: 'Google', catalogSource: 'global', openInNewTab: false, ...preferences })
  const outbound = []
  await context.route(hosts, async (route) => {
    outbound.push(route.request().url())
    await route.fulfill({ contentType: 'text/html', body: '<title>Destination</title>' })
  })
  await page.goto('/')
  return { input: page.getByRole('combobox', { name: preferences.locale === 'zh-CN' ? '搜索或提问' : 'Search or ask AI', exact: true }), outbound }
}

test('the empty search box opens AI tools only after a choice', async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const { input, outbound } = await launch({ page, context }, { openInNewTab: true })
  await expect(page.getByRole('listbox')).toBeHidden()
  await page.keyboard.press('/')
  await expect(input).toBeFocused()
  const choices = page.getByRole('listbox').getByRole('option')
  await expect(choices).toHaveText(['ChatGPT', 'Claude', 'Perplexity'])
  await input.press('Enter')
  expect(outbound).toEqual([])
  await input.press('Escape')
  await expect(page.getByRole('listbox')).toBeHidden()
  await input.press('ArrowDown')
  const popup = page.waitForEvent('popup')
  await input.press('Enter')
  await expect(await popup).toHaveURL('https://chatgpt.com/')
  await expect(page).toHaveURL(/\/$/)
})

test('ordinary questions offer AI actions and Enter searches the regional engine', async ({ page, context }) => {
  const { input, outbound } = await launch({ page, context }, { locale: 'zh-CN', search: 'auto', autocomplete: false })
  await expect(input).toHaveAttribute('placeholder', '搜索或提问')
  const term = '今晚做什么菜'
  await input.fill(term)
  const choices = page.getByRole('listbox').getByRole('option')
  await expect(choices).toHaveText(['ChatGPT复制提示词', 'Claude复制提示词', 'Perplexity搜索', 'Google搜索'])
  expect(outbound).toEqual([])
  await input.press('Enter')
  await expect(page).toHaveURL(url => url.hostname === 'www.google.com' && url.searchParams.get('q') === term)
})

test('intent ranks tools while unmodified Enter uses the selected engine', async ({ page, context }) => {
  const { input, outbound } = await launch({ page, context }, { search: 'Bing' })
  const choices = page.getByRole('listbox').getByRole('option')
  const term = 'Java 25 virtual thread 最佳实践'
  await input.fill('研究 climate evidence')
  await expect(choices.first()).toContainText('Perplexity')
  await input.fill(term)
  await expect(choices.first()).toContainText('GitHub')
  // Allow the existing 120ms remote completion debounce to expire.
  await page.waitForTimeout(350)
  expect(outbound).toEqual([])
  await input.press('Enter')
  await expect(page).toHaveURL(url => url.hostname === 'www.bing.com' && url.searchParams.get('q') === term)
})

for (const [command, host] of [['github', 'github.com'], ['google', 'www.google.com'], ['bing', 'www.bing.com'], ['perplexity', 'www.perplexity.ai']]) {
  test(`@${command} launches an encoded query without sending the command prefix`, async ({ page, context }) => {
    const { input, outbound } = await launch({ page, context })
    const term = 'example C++ & 中文'
    await input.fill(`@${command} ${term}`)
    await page.waitForTimeout(250)
    expect(outbound).toEqual([])
    await input.press('Enter')
    await expect(page).toHaveURL(url => url.hostname === host && url.searchParams.get('q') === term)
    if (command === 'github')
      expect(new URL(page.url()).searchParams.get('type')).toBe('Repositories')
    if (command === 'perplexity')
      expect(new URL(page.url()).searchParams.get('s')).toBe('o')
  })
}

test('bookmark commands and natural queries search the saved catalog privately', async ({ page, context }) => {
  const { input, outbound } = await launch({ page, context })
  const choices = page.getByRole('listbox').getByRole('option')
  await input.fill('帮我找那个部署静态网站的工具')
  await expect(choices).toHaveCount(1)
  await expect(choices.first()).toContainText('Vercel')
  await page.waitForTimeout(250)
  await input.fill('Private Atlas')
  await expect(choices.first()).toContainText('Private Atlas')
  await expect(choices.first()).toContainText('Work · Projects')
  await page.waitForTimeout(250)
  await input.fill('@bookmarks missing-secret')
  await expect(page.getByRole('status')).toContainText('No matching bookmarks')
  await input.press('Enter')
  await page.waitForTimeout(250)
  expect(outbound).toEqual([])
  await input.fill('@bookmarks Private Atlas')
  await choices.first().click()
  await expect(page).toHaveURL('https://project.example/atlas')
})

test('chat commands copy the prompt before offering the provider link', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  const { input, outbound } = await launch({ page, context })
  const term = 'write  hello("世界")'
  await input.fill(`@claude ${term}`)
  await input.press('Enter')
  await expect(page.getByRole('status')).toContainText('Prompt copied.')
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(term)
  expect(outbound).toEqual([])
  await page.getByRole('link', { name: 'Open Claude' }).click()
  await expect(page).toHaveURL('https://claude.ai/')
})

test('clipboard failure leaves the original prompt available for manual copy', async ({ page, context }) => {
  const { input, outbound } = await launch({ page, context })
  await page.evaluate(() => {
    Object.defineProperty(navigator.clipboard, 'writeText', {
      value: async () => { throw new DOMException('Denied', 'NotAllowedError') },
    })
  })
  await input.fill('@chatgpt hello')
  await input.press('Enter')
  await expect(page.getByRole('status')).toContainText('Couldn’t copy.')
  await expect(input).toHaveValue('@chatgpt hello')
  expect(outbound).toEqual([])
})
