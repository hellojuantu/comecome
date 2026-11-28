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
  }, { locale: 'en', catalogSource: 'global', openInNewTab: false, ...preferences })
  const outbound = []
  await context.route('**/*', async (route) => {
    const request = route.request()
    const url = request.url()
    if (hosts.test(url) || (new URL(url).protocol === 'https:' && ['fetch', 'xhr', 'script'].includes(request.resourceType()))) {
      outbound.push(url)
      await route.fulfill({ contentType: 'text/html', body: '<title>Destination</title>' })
    }
    else {
      await route.continue()
    }
  })
  await page.goto('/')
  return { input: page.getByRole('combobox', { name: preferences.locale === 'zh-CN' ? '问 ChatGPT' : 'Ask ChatGPT', exact: true }), outbound }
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

for (const locale of ['en', 'zh-CN']) {
  test(`Enter sends the complete question directly to ChatGPT (${locale})`, async ({ page, context }) => {
    const { input, outbound } = await launch({ page, context }, { locale, catalogSource: 'custom' })
    await expect(page.getByRole('search').getByRole('combobox')).toHaveCount(1)
    await expect(page.getByRole('search').locator('select')).toHaveCount(0)
    const term = 'Plan dinner & compare C++ #1 中文'
    await page.evaluate(() => Object.defineProperty(navigator.clipboard, 'writeText', {
      value: () => { throw new Error('Clipboard unavailable') },
    }))
    await input.fill(term)
    await expect(page.getByRole('listbox').getByRole('option')).toHaveText(['ChatGPT', 'Perplexity', 'Google'])
    // Give any debounced completion request time to reach the network.
    await page.waitForTimeout(350)
    expect(outbound).toEqual([])
    await input.press('Enter')
    await expect(page).toHaveURL(url => url.origin === 'https://chatgpt.com' && url.searchParams.get('q') === term && url.searchParams.get('hints') === 'search')
    expect(outbound).toHaveLength(1)
  })
}

test('a technical question offers GitHub and a keyboard choice opens the matching repositories', async ({ page, context }) => {
  const { input } = await launch({ page, context })
  const choices = page.getByRole('listbox').getByRole('option')
  const term = 'Java 25 virtual thread 最佳实践'
  await input.fill(term)
  await expect(choices).toHaveText(['ChatGPT', 'GitHub', 'Perplexity', 'Google'])
  await input.press('ArrowDown')
  await input.press('ArrowDown')
  await expect(choices.nth(1)).toHaveAttribute('aria-selected', 'true')
  await input.press('Enter')
  await expect(page).toHaveURL(url => url.hostname === 'github.com' && url.searchParams.get('q') === term)
})

for (const [command, host] of [['chatgpt', 'chatgpt.com'], ['github', 'github.com'], ['google', 'www.google.com'], ['perplexity', 'www.perplexity.ai']]) {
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
  await expect(choices.filter({ hasText: 'Private Atlas' })).toContainText('Work · Projects')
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

test('unsupported commands keep the prompt local', async ({ page, context }) => {
  const { input, outbound } = await launch({ page, context })
  for (const command of ['claude', 'bing']) {
    await input.fill(`@${command} private text`)
    await input.press('Enter')
    await expect(page.getByRole('status')).toContainText('Unknown command')
    await expect(input).toHaveValue(`@${command} private text`)
  }
  expect(outbound).toEqual([])
})

test('the submit button opens a new tab with the question when new tabs are enabled', async ({ page, context }) => {
  const { input } = await launch({ page, context }, { openInNewTab: true })
  await input.fill('lunch ideas')
  const popup = page.waitForEvent('popup')
  await page.getByRole('button', { name: 'Search', exact: true }).click()
  await expect(await popup).toHaveURL(url => url.hostname === 'chatgpt.com' && url.searchParams.get('q') === 'lunch ideas')
  await expect(page).toHaveURL(/\/$/)
})
