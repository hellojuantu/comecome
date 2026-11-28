import { expect, test } from '@playwright/test'
import { parseLauncherQuery } from '../../src/domain/search-launcher.ts'

const hosts = /https:\/\/(?:www\.google\.com|github\.com|www\.npmjs\.com|arxiv\.org|www\.perplexity\.ai|chatgpt\.com|gemini\.google\.com|claude\.ai|project\.example)\//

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
  const clipboard = []
  await context.exposeBinding('recordClipboard', (source, value) => clipboard.push(value))
  await page.addInitScript(() => {
    Object.defineProperty(navigator.clipboard, 'writeText', { value: text => window.recordClipboard(text) })
  })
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
  const search = page.getByRole('search')
  return { input: search.locator('input[role="combobox"]'), picker: search.locator('select'), outbound, clipboard }
}

test('the left selector starts on ChatGPT and empty Enter opens the selected home page', async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const { input, picker, outbound, clipboard } = await launch({ page, context }, { openInNewTab: true })
  await expect(picker).toHaveAccessibleName('Destination')
  await expect(picker).toHaveValue('chatgpt')
  await expect(picker.locator('option')).toHaveText(['ChatGPT', 'Claude', 'Gemini', 'Perplexity', 'Google'])
  const icon = page.getByRole('search').locator('.provider-icon')
  await expect(icon).toHaveAttribute('src', /\/icons-home\.svg\?v=[^#]+#chatgpt\.com$/)
  await expect.poll(() => icon.evaluate(image => image.complete && image.naturalWidth > 0)).toBe(true)
  const chatgptIcon = await icon.screenshot()
  await expect(page.getByRole('button', { name: 'Open ChatGPT' })).toBeVisible()
  await page.keyboard.press('Control+k')
  await expect(input).toBeFocused()
  await expect(page.getByRole('listbox')).toBeHidden()
  await picker.selectOption('claude')
  await expect(icon).toHaveAttribute('src', /\/icons-home\.svg\?v=[^#]+#claude\.ai$/)
  await expect.poll(() => icon.evaluate(image => image.complete && image.naturalWidth > 0)).toBe(true)
  expect((await icon.screenshot()).equals(chatgptIcon)).toBe(false)
  await expect(input).toHaveAccessibleName('Ask Claude')
  expect(outbound).toEqual([])
  const popup = page.waitForEvent('popup')
  await input.press('Enter')
  await expect(await popup).toHaveURL('https://claude.ai/')
  await expect(page).toHaveURL(/\/$/)
  expect(clipboard).toEqual([])
  await page.reload()
  await expect(picker).toHaveValue('chatgpt')
})

for (const [id, label, action, host, path] of [
  ['claude', 'Claude', 'Ask Claude', 'claude.ai', '/new'],
  ['gemini', 'Gemini', 'Ask Gemini', 'gemini.google.com', '/app'],
  ['perplexity', 'Perplexity', 'Ask Perplexity', 'www.perplexity.ai', '/search'],
  ['google', 'Google', 'Search Google', 'www.google.com', '/search'],
]) {
  test(`changing to ${label} keeps the question and opens its URL on Enter`, async ({ page, context }) => {
    await page.setViewportSize({ width: 320, height: 680 })
    const { input, picker, outbound, clipboard } = await launch({ page, context })
    const term = 'C++ & coffee #1 下午'
    await input.fill(term)
    await picker.selectOption(id)
    await expect(input).toHaveValue(term)
    await expect(input).toHaveAccessibleName(action)
    await expect(input).toHaveAttribute('placeholder', action)
    await expect(page.getByRole('button', { name: action, exact: true })).toBeVisible()
    const field = await input.boundingBox()
    const control = await picker.boundingBox()
    expect(control.x + control.width).toBeLessThanOrEqual(field.x + 1)
    expect(field.width).toBeGreaterThan(70)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
    expect(outbound).toEqual([])
    await input.press('Enter')
    await expect(page).toHaveURL(url => url.hostname === host && url.pathname === path && url.searchParams.get('q') === term)
    expect(outbound).toHaveLength(1)
    expect(clipboard).toEqual([])
  })
}

test('keyboard users can switch the destination and send the existing question', async ({ page, context }) => {
  const { input, picker } = await launch({ page, context })
  await page.keyboard.press('Control+k')
  await input.fill('nearest library')
  await page.keyboard.press('Shift+Tab')
  await expect(picker).toBeFocused()
  await page.keyboard.press('p')
  await expect(picker).toHaveValue('perplexity')
  await expect(input).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(url => url.hostname === 'www.perplexity.ai' && url.searchParams.get('q') === 'nearest library')
})

for (const locale of ['en', 'zh-CN']) {
  test(`Enter sends the complete question directly to ChatGPT (${locale})`, async ({ page, context }) => {
    const { input, picker, outbound, clipboard } = await launch({ page, context }, { locale, catalogSource: 'custom' })
    await expect(picker).toHaveAccessibleName(locale === 'en' ? 'Destination' : '目标平台')
    await expect(input).toHaveAccessibleName(locale === 'en' ? 'Ask ChatGPT' : '问 ChatGPT')
    const term = 'Plan dinner & compare C++ #1 中文'
    await input.fill(term)
    await expect(page.getByRole('listbox')).toBeHidden()
    // Give any debounced completion request time to reach the network.
    await page.waitForTimeout(350)
    expect(outbound).toEqual([])
    await input.press('Enter')
    await expect(page).toHaveURL(url => url.origin === 'https://chatgpt.com' && url.searchParams.get('q') === term && url.searchParams.get('hints') === 'search')
    expect(outbound).toHaveLength(1)
    expect(clipboard).toEqual([])
  })
}

test('a technical question offers GitHub and a keyboard choice opens the matching repositories', async ({ page, context }) => {
  const { input } = await launch({ page, context })
  const choices = page.getByRole('listbox').getByRole('option')
  const term = 'Java 25 virtual thread 最佳实践'
  await input.fill(term)
  await expect(choices).toHaveText(['GitHub'])
  await input.press('ArrowDown')
  await expect(choices.first()).toHaveAttribute('aria-selected', 'true')
  await input.press('Enter')
  await expect(page).toHaveURL(url => url.hostname === 'github.com' && url.searchParams.get('q') === term)
})

test('the @ menu puts personal bookmarks first, followed by source shortcuts', async ({ page, context }) => {
  const { input, picker, outbound } = await launch({ page, context })
  await picker.selectOption('gemini')
  await input.fill('@')
  const choices = page.getByRole('listbox').getByRole('option')
  await expect(choices).toHaveText(['@bookmarks', '@github', '@npm', '@arxiv'])
  await input.press('ArrowDown')
  await input.press('Enter')
  await expect(input).toHaveValue('@bookmarks ')
  await input.fill('@g')
  await expect(choices).toHaveText(['@github'])
  await choices.click()
  await expect(input).toHaveValue('@github ')
  const term = 'example C++ & 中文'
  await input.fill(`@github ${term}`)
  expect(outbound).toEqual([])
  await input.press('Enter')
  await expect(page).toHaveURL(url => url.hostname === 'github.com' && url.searchParams.get('q') === term && url.searchParams.get('type') === 'Repositories')
})

for (const [command, label, expectedURL] of [
  ['npm', 'npm', 'https://www.npmjs.com/search?q=C%2B%2B+%26+100%25+%E4%B8%AD%E6%96%87'],
  ['arxiv', 'arXiv', 'https://arxiv.org/search/?query=C%2B%2B+%26+100%25+%E4%B8%AD%E6%96%87&searchtype=all'],
]) {
  test(`@${command} opens the encoded query and keeps the selected AI destination`, async ({ page, context }) => {
    await page.setViewportSize({ width: 320, height: 680 })
    const { input, picker, outbound } = await launch({ page, context }, { openInNewTab: true })
    await picker.selectOption('gemini')
    await input.fill(`@${command[0]}`)
    const option = page.getByRole('option', { name: `@${command}`, exact: true })
    await option.click()
    await expect(input).toHaveValue(`@${command} `)
    await input.press('Enter')
    await expect(page.getByRole('status')).toContainText(`Type your query after @${command}`)
    await input.fill(`@${command} C++ & 100% 中文`)
    await expect(page.getByRole('listbox').getByRole('option')).toHaveText(label)
    expect(outbound).toEqual([])
    const popup = page.waitForEvent('popup')
    await input.press('Enter')
    await expect(await popup).toHaveURL(expectedURL)
    await expect(picker).toHaveValue('gemini')
    expect(outbound).toEqual([expectedURL])
  })
}

for (const term of ['How do I organize bookmarks in Firefox?', 'How do I export my saved bookmarks?', '帮我找一个部署静态网站的工具']) {
  test(`general question follows the selected platform: ${term}`, async ({ page, context }) => {
    const { input, picker, outbound } = await launch({ page, context })
    await picker.selectOption('claude')
    await input.fill(term)
    expect(outbound).toEqual([])
    await input.press('Enter')
    await expect(page).toHaveURL(url => url.hostname === 'claude.ai' && url.searchParams.get('q') === term)
  })
}

test('asking for a personal bookmark keeps even an unmatched query local', async ({ page, context }) => {
  const { input, outbound } = await launch({ page, context })
  await input.fill('find my saved private project not in the catalog')
  await input.press('Enter')
  await expect(page.getByRole('status')).toContainText('No matching bookmarks')
  await expect(page).toHaveURL('/')
  expect(outbound).toEqual([])
  await input.fill('find my saved Private Atlas')
  await input.press('Enter')
  await expect(page).toHaveURL('https://project.example/atlas')
})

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
  for (const command of ['chatgpt', 'claude', 'gemini', 'perplexity', 'google', 'unknown']) {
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
  await page.getByRole('button', { name: 'Ask ChatGPT', exact: true }).click()
  await expect(await popup).toHaveURL(url => url.hostname === 'chatgpt.com' && url.searchParams.get('q') === 'lunch ideas')
  await expect(page).toHaveURL(/\/$/)
})

test('the body / shortcut opens the local action menu; Enter selects the highlighted action', async ({ page, context }) => {
  const { input, picker, outbound, clipboard } = await launch({ page, context })
  await picker.selectOption('google')
  await input.blur()
  await page.keyboard.press('/')
  await expect(input).toBeFocused()
  await expect(input).toHaveValue('/')
  const choices = page.getByRole('search').getByRole('listbox').getByRole('option')
  await expect(choices).toHaveText(['/addAdd a bookmark', '/settingsOpen preferences'])
  await input.press('ArrowDown')
  await input.press('Enter')
  await expect(choices).toHaveCount(0)
  expect(outbound).toEqual([])
  expect(clipboard).toEqual([])
})

test('add hands the bookmark form an empty string or the full URL', () => {
  const url = 'https://example.org/docs?q=C%2B%2B&lang=en#intro'
  expect(parseLauncherQuery('/add')).toEqual({ kind: 'actions', names: ['add'], argument: '' })
  expect(parseLauncherQuery(`/add ${url}`)).toEqual({ kind: 'actions', names: ['add'], argument: url })
  expect(parseLauncherQuery('/settings')).toEqual({ kind: 'actions', names: ['settings'], argument: '' })
})

test.describe('mobile actions', () => {
  test.use({ hasTouch: true })

  test('touch users can choose bookmarks and settings from the two menus', async ({ page, context }) => {
    await page.setViewportSize({ width: 320, height: 680 })
    const { input, outbound, clipboard } = await launch({ page, context })
    await input.tap()
    await expect(page.getByRole('status')).toHaveText('Type @ for shortcuts or / for actions.')
    await input.fill('@')
    const choices = page.getByRole('search').getByRole('listbox').getByRole('option')
    await expect(choices).toHaveText(['@bookmarks', '@github', '@npm', '@arxiv'])
    await choices.first().tap()
    await expect(input).toHaveValue('@bookmarks ')
    await input.fill('/s')
    await expect(choices).toHaveText(['/settingsOpen preferences'])
    await choices.first().tap()
    await expect(page).toHaveURL('/setting')
    await expect(page.getByRole('link', { name: 'Preferences', exact: true })).toBeVisible()
    expect(outbound).toEqual([])
    expect(clipboard).toEqual([])
  })
})

test('retired, unknown and invalid actions stay local', async ({ page, context }) => {
  const { input, outbound, clipboard } = await launch({ page, context })
  for (const value of ['/summarize private notes', '/compare A B', '/translate secret', '/mystery', '/settings extra', '@gemini /add', '@github /settings']) {
    await input.fill(value)
    await input.press('Enter')
    await expect(page.getByRole('status')).toBeVisible()
    await expect(input).toHaveValue(value)
    await expect(page).toHaveURL('/')
  }
  expect(outbound).toEqual([])
  expect(clipboard).toEqual([])
})
