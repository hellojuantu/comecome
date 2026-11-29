import { devices, expect, test } from '@playwright/test'
import { PNG } from 'playwright-core/lib/utilsBundle'
import { parseLauncherQuery } from '../../src/domain/search-launcher.ts'
import { writeBrowserState } from './support/browser-state.mjs'

const hosts = /https:\/\/(?:www\.google\.com|github\.com|www\.perplexity\.ai|chatgpt\.com|claude\.ai|project\.example)\//
const googleSuggestions = 'https://www.google.com/complete/search?'

async function launch({ page, context }, preferences = {}, additionalSites = []) {
  await page.goto('/')
  const catalog = additionalSites === null
    ? null
    : JSON.stringify([{
      id: 1,
      name: 'Work',
      groupList: [{
        id: 2,
        name: 'Projects',
        siteList: [
          { id: 3, name: 'Private Atlas', url: 'https://project.example/atlas' },
          { id: 4, name: 'Vercel', url: 'https://vercel.com/' },
          ...additionalSites,
        ],
      }],
    }])
  await writeBrowserState(page, {
    settings: JSON.stringify({ locale: 'en', ...preferences }),
    catalog,
  })
  const clipboard = []
  await context.exposeBinding('recordClipboard', (source, value) => clipboard.push(value))
  await page.addInitScript(() => {
    Object.defineProperty(navigator.clipboard, 'writeText', { value: text => window.recordClipboard(text) })
  })
  const outbound = []
  await context.route('**/*', async (route) => {
    const request = route.request()
    const url = request.url()
    if (url.startsWith(googleSuggestions)) {
      await route.abort()
    }
    else if (hosts.test(url) || (new URL(url).protocol === 'https:' && ['fetch', 'xhr', 'script'].includes(request.resourceType()))) {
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
  const { input, picker, outbound, clipboard } = await launch({ page, context })
  await expect(picker).toHaveAccessibleName('Destination')
  await expect(picker).toHaveValue('chatgpt')
  await expect(picker.locator('option')).toHaveText(['ChatGPT', 'Claude', 'Perplexity', 'Google'])
  const icon = page.getByRole('search').locator('.provider-icon')
  await expect(icon).toHaveAttribute('src', '/site/chatgpt.com.svg')
  await expect.poll(() => icon.evaluate(image => image.complete && image.naturalWidth > 0)).toBe(true)
  const chatgptIcon = await icon.screenshot()
  await expect(page.getByRole('button', { name: 'Open ChatGPT' })).toBeVisible()
  await page.keyboard.press('Control+k')
  await expect(input).toBeFocused()
  await expect(page.getByRole('listbox')).toBeHidden()
  await picker.selectOption('claude')
  await expect(icon).toHaveAttribute('src', '/site/claude.ai.svg')
  await expect.poll(() => icon.evaluate(image => image.complete && image.naturalWidth > 0)).toBe(true)
  expect((await icon.screenshot()).equals(chatgptIcon)).toBe(false)
  await expect(input).toHaveAccessibleName('Ask Claude')
  expect(outbound).toEqual([])
  await input.press('Enter')
  await expect(page).toHaveURL('https://claude.ai/')
  expect(context.pages()).toEqual([page])
  expect(clipboard).toEqual([])
})

test('Preferences saves the default destination and a homepage switch lasts for one visit', async ({ page }) => {
  await page.goto('/setting')
  const preference = page.getByLabel('Default AI or search engine')
  const destination = page.getByRole('combobox', { name: 'Destination', exact: true })
  await expect(preference).toHaveValue('chatgpt')
  const labels = await preference.locator('option').allTextContents()
  await preference.selectOption('claude')
  await page.getByRole('link', { name: 'Back to home', exact: true }).click()
  await expect(destination.locator('option')).toHaveText(labels)
  await expect(destination).toHaveValue('claude')
  await expect(page.getByPlaceholder('Ask Claude')).toBeVisible()
  await destination.selectOption('google')
  await expect(page.getByPlaceholder('Search Google')).toBeVisible()
  await page.reload()
  await expect(destination).toHaveValue('claude')

  await page.goto('/setting')
  await expect(preference).toHaveValue('claude')
  await page.getByRole('button', { name: 'Restore defaults' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Restore', exact: true }).click()
  await expect(destination).toHaveValue('chatgpt')
})

test('the platform icon keeps its resting surface without a hover tooltip', async ({ page }) => {
  await page.goto('/')
  const search = page.getByRole('search')
  const picker = search.getByRole('combobox', { name: 'Destination' })
  const face = search.locator('.selection-face')

  await picker.selectOption('perplexity')
  await expect(search.getByRole('combobox', { name: 'Ask Perplexity' })).toBeFocused()
  await page.mouse.move(0, 0)
  const rest = await face.evaluate(element => getComputedStyle(element).backgroundColor)
  await picker.hover()
  await expect(face).toHaveCSS('background-color', rest)
  await expect(search.locator('.app-select [title], .app-select[title]')).toHaveCount(0)
})

for (const [id, label, action, host, path] of [
  ['claude', 'Claude', 'Ask Claude', 'claude.ai', '/new'],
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

for (const colorScheme of ['light', 'dark']) {
  test(`launcher Tab and Escape keep a quiet focus treatment in ${colorScheme} mode`, async ({ page, context }) => {
    await page.emulateMedia({ colorScheme })
    const { input, picker } = await launch({ page, context })
    const search = page.getByRole('search')
    const icon = search.locator('.provider-icon')
    const face = search.locator('.selection-face')
    const baseBorder = await search.evaluate(element => getComputedStyle(element).borderColor)
    const baseSearchFill = await search.evaluate(element => getComputedStyle(element).backgroundColor)
    const baseFill = await face.evaluate(element => getComputedStyle(element).backgroundColor)
    await expect(icon).toHaveCSS('width', '28px')
    await expect(icon).toHaveCSS('height', '28px')

    await page.keyboard.press('Control+k')
    await input.fill('@ver')
    await expect(page.getByRole('listbox')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('listbox')).toBeHidden()
    await expect(input).toBeFocused()
    await expect(search).not.toHaveCSS('background-color', baseSearchFill)
    await page.keyboard.press('Shift+Tab')
    await expect(picker).toBeFocused()
    await expect(face).toHaveCSS('outline-style', 'none')
    await expect(face).not.toHaveCSS('background-color', baseFill)
    await expect(search).toHaveCSS('border-color', baseBorder)

    await page.keyboard.press('Tab')
    await expect(input).toBeFocused()
    const clear = search.getByRole('button', { name: 'Clear search' })
    await clear.focus()
    await expect(clear).toBeFocused()
    await expect(clear).toHaveCSS('outline-style', 'none')
    await expect(clear).toHaveCSS('box-shadow', 'none')
    await expect(search).toHaveCSS('border-color', baseBorder)
  })
}

test('the selector keeps the system keyboard cue in forced colors', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'Chromium emulates forced colors')
  await page.emulateMedia({ forcedColors: 'active' })
  const { input, picker } = await launch({ page, context })
  await input.focus()
  await page.keyboard.press('Shift+Tab')
  await expect(picker).toBeFocused()
  await expect(picker).toHaveCSS('opacity', '1')
  await expect(picker).toHaveCSS('outline-style', 'solid')
})

for (const locale of ['en', 'zh-CN']) {
  test(`Enter sends the complete question directly to ChatGPT (${locale})`, async ({ page, context }) => {
    const { input, picker, outbound, clipboard } = await launch({ page, context }, { locale })
    await expect(picker).toHaveAccessibleName(locale === 'en' ? 'Destination' : '目标平台')
    await expect(input).toHaveAccessibleName(locale === 'en' ? 'Ask ChatGPT' : '问 ChatGPT')
    const term = 'Plan dinner & compare C++ #1 中文'
    await Promise.all([
      page.waitForRequest(`${googleSuggestions}*`),
      input.fill(term),
    ])
    await expect(page.getByRole('listbox')).toBeHidden()
    expect(outbound).toEqual([])
    await input.press('Enter')
    await expect(page).toHaveURL(url => url.origin === 'https://chatgpt.com' && url.searchParams.get('q') === term)
    expect(outbound).toHaveLength(1)
    expect(clipboard).toEqual([])
  })
}

test('Google receives a typed prefix without opening a matching built-in bookmark', async ({ page, context }) => {
  await context.route(`${googleSuggestions}*`, route => route.abort())
  await context.route('https://www.google.com/search?*', route => route.fulfill({ body: 'Google' }))
  await page.goto('/')
  const search = page.getByRole('search')
  await search.getByRole('combobox', { name: 'Destination' }).selectOption('google')
  const input = search.getByRole('combobox', { name: 'Search Google' })
  await input.fill('typ')
  await expect(input).toHaveAttribute('aria-expanded', 'false')
  await expect(page.getByRole('listbox')).toBeHidden()
  await input.press('ArrowDown')
  await expect(page).toHaveURL('/')
  await input.press('Enter')
  await expect(page).toHaveURL('https://www.google.com/search?q=typ')
  expect(context.pages()).toEqual([page])
})

test('the bookmark menu reuses grid icons without fetching icons for search', async ({ page, browserName }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  const requests = []
  await page.route(url => url.href.includes('private-icon.example'), (route) => {
    requests.push(route.request().url())
    return route.abort()
  })
  const iconUrl = 'https://0x3.com/icon?host=shared.example'
  let gridRequests = 0
  await page.route(iconUrl, (route) => {
    gridRequests++
    return route.fulfill({
      contentType: 'image/svg+xml',
      headers: { 'cache-control': 'no-store' },
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><style>rect{fill:#ef0780}@media(prefers-color-scheme:dark){rect{fill:#0050ff}}</style><rect width="32" height="32"/></svg>',
    })
  })
  await page.goto('/')
  const folder = (id, name, ...siteList) => ({ id, name, groupList: [{ id, name, siteList }] })
  await writeBrowserState(page, {
    settings: JSON.stringify({ locale: 'en', iconStyle: 'Vivid' }),
    catalog: JSON.stringify([
      folder(1, 'Work', { id: 3, name: 'Vercel', url: 'https://vercel.com/' }, { id: 5, name: 'Shared site', url: 'https://shared.example/' }),
      folder(2, 'Other', { id: 4, name: 'Private Atlas', url: 'https://private-icon.example/', favicon: 'https://private-icon.example/icon.png' }),
    ]),
  })
  await page.reload()
  const gridIcon = page.getByRole('link', { name: 'Shared site' }).locator('img')
  await expect.poll(() => gridIcon.evaluate(img => img.complete && img.naturalWidth > 0)).toBe(true)
  const input = page.getByRole('search').getByRole('combobox', { name: 'Ask ChatGPT' })
  const choices = page.getByRole('listbox').getByRole('option')
  await input.fill('@')
  const custom = choices.filter({ hasText: 'Shared site' }).locator('.option-icon')
  async function centerColor(locator) {
    const screenshot = PNG.sync.read(await locator.screenshot({ scale: 'css' }))
    const center = 4 * (Math.floor(screenshot.height / 2) * screenshot.width + Math.floor(screenshot.width / 2))
    return [...screenshot.data.subarray(center, center + 3)]
  }
  expect(await centerColor(custom)).toEqual([239, 7, 128])
  await expect(choices.filter({ hasText: 'Private Atlas' }).locator('.option-icon')).toBeVisible()
  const bundled = choices.filter({ hasText: 'Vercel' }).locator('img')
  await expect(bundled).toHaveAttribute('src', /^\/site\//)
  await expect.poll(() => bundled.evaluate(img => img.complete && img.naturalWidth > 0)).toBe(true)
  await input.fill('@shared')
  await page.emulateMedia({ colorScheme: 'dark' })
  await expect(page.locator('html')).toHaveClass(/dark/)
  if (browserName === 'chromium')
    await expect.poll(() => centerColor(gridIcon)).toEqual([0, 80, 255])
  await expect.poll(() => centerColor(custom)).toEqual(await centerColor(gridIcon))
  expect(gridRequests).toBe(1)
  expect(requests).toEqual([])
})

test('mention selection stays local and inserts a bookmark reference into a question', async ({ page, context }) => {
  const { input, picker, outbound, clipboard } = await launch({ page, context })
  await picker.selectOption('claude')
  await input.fill('Explain @ver')
  const choices = page.getByRole('listbox').getByRole('option')
  await expect(choices).toHaveCount(1)
  await expect(choices.first()).toContainText('Vercel')
  await input.press('ArrowDown')
  await input.press('Enter')
  await expect(input).toHaveValue('Explain @Vercel ')
  await expect(page).toHaveURL('/')
  expect(outbound).toEqual([])
  await input.type('deployment')
  await input.press('Enter')
  await expect(page).toHaveURL(url => url.hostname === 'claude.ai' && url.searchParams.get('q') === 'Explain [Vercel](https://vercel.com/) deployment')
  expect(outbound).toHaveLength(1)
  expect(clipboard).toEqual([])
})

for (const action of ['pointer', 'keyboard']) {
  test(`the bookmark Open action navigates directly by ${action}`, async ({ page, context }) => {
    const { input, outbound } = await launch({ page, context })
    await input.fill('Question about @private')
    const option = page.getByRole('option').filter({ hasText: 'Private Atlas' })
    await expect(option).toHaveCount(1)
    if (action === 'keyboard') {
      await input.press('Alt+Enter')
    }
    else {
      const open = option.getByText('Open', { exact: true })
      await expect(open).toHaveAttribute('href', 'https://project.example/atlas')
      await open.click()
    }
    await expect(page).toHaveURL('https://project.example/atlas')
    expect(outbound).toEqual(['https://project.example/atlas'])
  })
}

test('a mention switches Google to ChatGPT and retains the requested action', async ({ page, context }) => {
  const { input, picker, outbound } = await launch({ page, context })
  await picker.selectOption('google')
  await input.fill('Summarize @ver')
  await page.getByRole('listbox').getByRole('option').filter({ hasText: 'Vercel' }).click()
  await expect(picker).toHaveValue('chatgpt')
  await expect(input).toHaveValue('Summarize @Vercel ')
  await input.type('and explain deployment')
  expect(outbound).toEqual([])
  await input.press('Enter')
  await expect(page).toHaveURL(url => url.hostname === 'chatgpt.com' && url.searchParams.get('q') === 'Summarize [Vercel](https://vercel.com/) and explain deployment' && !url.searchParams.has('hints'))
})

test('mention results search the default catalog before the first edit', async ({ page, context }) => {
  const { input, outbound } = await launch({ page, context }, {}, null)
  const choices = page.getByRole('listbox').getByRole('option')
  await input.fill('@private')
  await expect(choices.filter({ hasText: 'Private Atlas' })).toHaveCount(0)
  await input.fill('@x')
  await choices.filter({ has: page.getByText('X', { exact: true }) }).click()
  await expect(input).toHaveValue('@X ')
  await input.pressSequentially('explain how Lists work')
  expect(outbound).toEqual([])
  await input.press('Enter')
  await expect(page).toHaveURL(url => url.hostname === 'chatgpt.com' && url.searchParams.get('q') === '[X](https://x.com/) explain how Lists work')
})

test('bare @ lists the active catalog and can be dismissed by keyboard or outside click', async ({ page, context }) => {
  const { input, outbound } = await launch({ page, context })
  const choices = page.getByRole('listbox').getByRole('option')
  await input.fill('@')
  await expect(choices).toHaveCount(2)
  await expect(choices.nth(0)).toContainText('Private Atlas')
  await expect(choices.nth(1)).toContainText('Vercel')
  await input.press('Escape')
  await expect(page.getByRole('listbox')).toBeHidden()
  await input.click()
  await expect(choices).toHaveCount(2)
  await page.locator('time').click()
  await expect(page.getByRole('listbox')).toBeHidden()
  await expect(input).toHaveValue('@')
  expect(outbound).toEqual([])
})

test('multiple inline mentions retain their text and become links when sent', async ({ page, context }) => {
  const { input, outbound } = await launch({ page, context })
  const choices = page.getByRole('listbox').getByRole('option')
  await input.fill('Compare @ver')
  await choices.filter({ hasText: 'Vercel' }).click()
  await input.type('and @pri')
  await choices.filter({ hasText: 'Private Atlas' }).click()
  await expect(input).toHaveValue('Compare @Vercel and @Private Atlas ')
  expect(outbound).toEqual([])
  await input.press('Enter')
  await expect(page).toHaveURL(url => url.hostname === 'chatgpt.com' && url.searchParams.get('q') === 'Compare [Vercel](https://vercel.com/) and [Private Atlas](https://project.example/atlas)')
})

test('removing one of two same-title mentions keeps only the selected URL', async ({ page, context }) => {
  const { input, outbound } = await launch({ page, context }, {}, [
    { id: 5, name: 'Guide', url: 'https://alpha.example/guide' },
    { id: 6, name: 'Guide', url: 'https://beta.example/guide' },
  ])
  const choices = page.getByRole('listbox').getByRole('option')
  await input.fill('@gui')
  await choices.filter({ hasText: 'alpha.example' }).click()
  await input.pressSequentially('@gui')
  await choices.filter({ hasText: 'beta.example' }).click()
  await expect(input).toHaveValue('@Guide @Guide ')
  await input.evaluate(field => field.setSelectionRange(0, 7))
  await input.press('Backspace')
  await input.press('End')
  expect(outbound).toEqual([])
  await input.press('Enter')
  await expect(page).toHaveURL(url => url.hostname === 'chatgpt.com' && url.searchParams.get('q') === '[Guide](https://beta.example/guide)')
})

for (const term of ['How do I organize bookmarks in Firefox?', 'find my saved Private Atlas', 'Java 25 virtual thread 最佳实践', 'research papers on virtual threads', '动']) {
  test(`general question follows the selected platform: ${term}`, async ({ page, context }) => {
    const { input, picker, outbound } = await launch({ page, context })
    await picker.selectOption('claude')
    await input.fill(term)
    await expect(page.getByRole('listbox')).toBeHidden()
    expect(outbound).toEqual([])
    await input.press('Enter')
    await expect(page).toHaveURL(url => url.hostname === 'claude.ai' && url.searchParams.get('q') === term)
  })
}

test('the submit button sends the question in the current tab', async ({ page, context }) => {
  const { input } = await launch({ page, context }, { openInNewTab: true })
  await input.fill('lunch ideas')
  await page.getByRole('button', { name: 'Ask ChatGPT', exact: true }).click()
  await expect(page).toHaveURL(url => url.hostname === 'chatgpt.com' && url.searchParams.get('q') === 'lunch ideas')
  expect(context.pages()).toEqual([page])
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
  const { userAgent, deviceScaleFactor, hasTouch, isMobile } = devices['iPhone SE']
  test.use({ userAgent, deviceScaleFactor, hasTouch, isMobile, viewport: { width: 320, height: 680 } })

  async function countPixels(icon, matches) {
    await icon.evaluate(image => image.decode())
    const { data } = PNG.sync.read(await icon.screenshot({ scale: 'css' }))
    let count = 0
    for (let i = 0; i < data.length; i += 4) {
      if (matches(data[i], data[i + 1], data[i + 2]))
        count++
    }
    return count
  }

  for (const [system, appearance, ink] of [['light', 'dark', 255], ['dark', 'light', 0]]) {
    test(`site icons follow ${appearance} appearance with a ${system} system`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: system })
      await page.goto('/')
      const search = page.getByRole('search')
      const picker = search.getByRole('combobox', { name: 'Destination' })
      const icon = search.locator('.provider-icon')
      const isInk = (r, g, b) => r === ink && g === ink && b === ink

      await expect(icon).toBeVisible()
      await page.getByRole('link', { name: 'Settings', exact: true }).click()
      await page.getByRole('combobox', { name: 'Appearance', exact: true }).selectOption(appearance)
      await page.getByRole('link', { name: 'Back to home', exact: true }).click()
      expect(await countPixels(icon, isInk)).toBeGreaterThan(20)
      await picker.selectOption('claude')
      expect(await countPixels(icon, (r, g, b) => Math.max(r, g, b) - Math.min(r, g, b) > 48)).toBeGreaterThan(20)
      await picker.selectOption('chatgpt')
      expect(await countPixels(icon, isInk)).toBeGreaterThan(20)

      // Count visible strokes without assuming the browser's antialiasing.
      const visibleStroke = appearance === 'dark'
        ? (r, g, b) => Math.min(r, g, b) > 135
        : (r, g, b) => Math.max(r, g, b) < 100
      const bookmarkIcon = name => page.getByRole('link', { name, exact: true }).locator('img')
      expect(await countPixels(bookmarkIcon('ChatGPT'), visibleStroke)).toBeGreaterThan(20)
      for (const name of ['GitHub', 'Framer']) {
        await search.getByRole('combobox', { name: 'Ask ChatGPT' }).fill(`@${name}`)
        const suggestion = search.getByRole('option').filter({ hasText: name }).first()
        expect(await countPixels(suggestion.locator('img'), visibleStroke)).toBeGreaterThan(20)
      }
    })
  }

  test('a long Chinese bookmark title leaves the Open action tappable', async ({ page, context }) => {
    const title = '很长的书签名称'.repeat(8)
    const url = 'https://project.example/mobile'
    const { input } = await launch({ page, context }, { locale: 'zh-CN' }, [{ id: 5, name: title, url }])
    await input.fill('@很长的书签')
    const action = page.getByRole('option').filter({ hasText: title }).getByText('打开', { exact: true })
    await expect(action).toBeInViewport({ ratio: 1 })
    const dimensions = await action.evaluate(link => [link.offsetWidth, link.offsetHeight])
    expect(Math.min(...dimensions)).toBeGreaterThanOrEqual(44)
    await action.tap()
    await expect(page).toHaveURL(url)
  })

  test('choosing a destination returns the touch highlight to rest while typing', async ({ page }) => {
    await page.goto('/')
    const picker = page.getByRole('combobox', { name: 'Destination' })
    const face = page.getByRole('search').locator('.selection-face')
    const rest = await face.evaluate(element => getComputedStyle(element).backgroundColor)
    await picker.tap()
    await picker.selectOption('claude')
    await expect(page.getByRole('combobox', { name: 'Ask Claude' })).toBeFocused()
    await expect(face).toHaveCSS('background-color', rest)
  })

  test('touch users can choose bookmarks and settings from the two menus', async ({ page, context }) => {
    const { input, outbound, clipboard } = await launch({ page, context })
    await input.tap()
    await expect(page.getByRole('status')).toBeHidden()
    await input.fill('@')
    const choices = page.getByRole('search').getByRole('listbox').getByRole('option')
    await expect(choices).toHaveCount(2)
    await page.locator('time').tap()
    await expect(choices).toHaveCount(0)
    await expect(input).toHaveValue('@')
    await input.tap()
    await expect(choices).toHaveCount(2)
    await choices.filter({ hasText: 'Vercel' }).tap()
    await expect(input).toHaveValue('@Vercel ')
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
  for (const value of ['/summarize private notes', '/compare A B', '/translate secret', '/mystery', '/settings extra']) {
    await input.fill(value)
    await input.press('Enter')
    await expect(page.getByRole('status')).toBeVisible()
    await expect(input).toHaveValue(value)
    await expect(page).toHaveURL('/')
  }
  expect(outbound).toEqual([])
  expect(clipboard).toEqual([])
})
