import { expect, test } from '@playwright/test'

const hosts = /https:\/\/(?:www\.google\.com|github\.com|www\.perplexity\.ai|chatgpt\.com|gemini\.google\.com|claude\.ai|project\.example)\//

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

test('slash actions wait for an AI destination when Google is selected', async ({ page, context }) => {
  const { input, picker, outbound } = await launch({ page, context })
  await picker.selectOption('google')
  await input.fill('/summarize Friday notes')
  await input.press('Enter')
  await expect(page.getByRole('status')).toHaveText('Choose an AI to run a slash action.')
  expect(outbound).toHaveLength(0)

  await picker.selectOption('gemini')
  await expect(page.getByRole('search').locator('.provider-icon')).toHaveAttribute('src', /\/icons-home\.svg\?v=[^#]+#gemini\.google\.com$/)
  await input.press('Enter')
  await expect(page).toHaveURL(url => url.hostname === 'gemini.google.com' && url.searchParams.get('q') === 'Summarize the following text:\n\nFriday notes')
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

for (const [command, host] of [['chatgpt', 'chatgpt.com'], ['claude', 'claude.ai'], ['gemini', 'gemini.google.com'], ['github', 'github.com'], ['google', 'www.google.com'], ['perplexity', 'www.perplexity.ai']]) {
  test(`@${command} launches an encoded query without sending the command prefix`, async ({ page, context }) => {
    const { input, picker, outbound } = await launch({ page, context })
    await picker.selectOption(command === 'google' ? 'claude' : 'google')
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

test('@gemini opens the Chrome shortcut URL and leaves the selected destination in place', async ({ page, context }) => {
  const { input, picker, clipboard } = await launch({ page, context }, { openInNewTab: true })
  await picker.selectOption('claude')
  await input.fill('@gem')
  await page.getByRole('option', { name: '@gemini' }).click()
  await expect(input).toHaveValue('@gemini ')
  await input.press('End')
  await input.pressSequentially('2+2 & C#')
  const popup = page.waitForEvent('popup')
  await input.press('Enter')
  await expect(await popup).toHaveURL('https://gemini.google.com/app?q=2%2B2+%26+C%23')
  await expect(picker).toHaveValue('claude')
  expect(clipboard).toEqual([])
})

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
  for (const command of ['baidu', 'bing']) {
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

test('the keyboard / shortcut lists actions and runs summarize on the active provider', async ({ page, context }) => {
  await page.setViewportSize({ width: 320, height: 680 })
  const { input, picker, outbound, clipboard } = await launch({ page, context })
  await picker.selectOption('claude')
  await input.blur()
  await page.keyboard.press('/')
  await expect(input).toBeFocused()
  await expect(input).toHaveValue('/')
  await expect(page.getByRole('listbox').getByRole('option')).toHaveText(['/summarize', '/translate', '/compare'])
  await input.press('ArrowDown')
  await input.press('Enter')
  await expect(input).toHaveValue('/summarize ')
  await input.press('Enter')
  await expect(page.getByRole('status')).toContainText('Add text after /summarize')
  expect(outbound).toEqual([])
  await input.fill('/summarize R&D + C#')
  await input.press('Enter')
  await expect(page).toHaveURL(url => url.hostname === 'claude.ai' && url.pathname === '/new' && url.searchParams.get('q') === 'Summarize the following text:\n\nR&D + C#')
  expect(clipboard).toEqual([])
})

test.describe('mobile actions', () => {
  test.use({ hasTouch: true })

  test('touch discovery and a platform-prefixed action use the same list', async ({ page, context }) => {
    await page.setViewportSize({ width: 320, height: 680 })
    const { input, picker, outbound, clipboard } = await launch({ page, context }, { openInNewTab: true })
    await input.tap()
    await expect(page.getByRole('status')).toHaveText('Type @ for destinations or / for actions.')
    await input.fill('@gemini /com')
    const choice = page.getByRole('option', { name: '/compare' })
    await expect(choice).toBeInViewport()
    await choice.tap()
    await expect(input).toHaveValue('@gemini /compare ')
    await input.fill('@gemini /compare A & B')
    expect(outbound).toEqual([])
    const popup = page.waitForEvent('popup')
    await input.press('Enter')
    await expect(await popup).toHaveURL(url => url.hostname === 'gemini.google.com' && url.pathname === '/app' && url.searchParams.get('q') === 'Compare the following items and explain their key differences:\n\nA & B')
    await expect(picker).toHaveValue('chatgpt')
    expect(clipboard).toEqual([])
  })
})

for (const [argument, language] of [['你好', 'English'], ['--to Brazilian Portuguese: 你好', 'Brazilian Portuguese']]) {
  test(`/translate sends the specified text and target language (${language})`, async ({ page, context }) => {
    const { input } = await launch({ page, context })
    await input.fill(`/translate ${argument}`)
    await input.press('Enter')
    await expect(page).toHaveURL(url => url.hostname === 'chatgpt.com' && url.searchParams.get('q') === `Translate the following text into ${language}:\n\n你好`)
  })
}

test('incomplete and unknown actions retain the input without an external request', async ({ page, context }) => {
  const { input, outbound, clipboard } = await launch({ page, context })
  for (const value of ['/compare', '/mystery do something', '/translate --to Spanish:', '@gemini /translate', '@claude /unknown text', '@github /compare A B']) {
    await input.fill(value)
    await input.press('Enter')
    await expect(page.getByRole('status')).toBeVisible()
    await expect(input).toHaveValue(value)
    await expect(page).toHaveURL('/')
  }
  expect(outbound).toEqual([])
  expect(clipboard).toEqual([])
})
