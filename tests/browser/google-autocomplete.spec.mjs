import { expect, test } from '@playwright/test'
import { writeBrowserState } from './support/browser-state.mjs'

const googleSuggestions = 'https://www.google.com/complete/search?*'

async function returnSuggestions(route, suggestions) {
  const url = new URL(route.request().url())
  const callback = url.searchParams.get('callback')
  expect(callback).toMatch(/^[$\w]+$/)
  await route.fulfill({
    contentType: 'text/javascript',
    body: `try { parent.document.documentElement.dataset.suggestionScriptAccess = 'true' } catch {}\n${callback}(${JSON.stringify([url.searchParams.get('q'), suggestions])})`,
  })
}

test('Google autocomplete works even if saved data asks to turn it off', async ({ page }) => {
  const requests = []
  await page.route(googleSuggestions, async (route) => {
    requests.push(route.request())
    await returnSuggestions(route, ['typ', 'typing test', 'typing test', '<b>typing club</b>'])
  })
  await page.route('https://chatgpt.com/**', route => route.fulfill({ body: 'Destination' }))
  await page.goto('/')
  await writeBrowserState(page, { settings: JSON.stringify({ googleAutocomplete: false }) })

  await page.goto('/setting')
  await expect(page.getByLabel('Interface language', { exact: true })).toBeVisible()
  await expect(page.getByText('Google autocomplete', { exact: true })).toHaveCount(0)
  await page.getByRole('link', { name: 'Back to home', exact: true }).click()
  const query = page.getByRole('combobox', { name: 'Ask ChatGPT' })
  await query.focus()
  await expect(page.getByRole('listbox')).toBeHidden()
  expect(requests).toHaveLength(0)
  await query.fill('typ')

  const options = page.getByRole('listbox').getByRole('option')
  await expect(options).toHaveText(['typing test', '<b>typing club</b>'])
  expect(await page.locator('html').getAttribute('data-suggestion-script-access')).toBeNull()
  expect(requests).toHaveLength(1)
  expect((await requests[0].allHeaders()).referer).toBeUndefined()
  await options.first().click()
  await expect(page).toHaveURL(url => url.origin === 'https://chatgpt.com' && url.searchParams.get('q') === 'typing test')
})

test.describe('launcher autocomplete', () => {
  test.use({ locale: 'ja-JP' })

  test.beforeEach(async ({ page }) => {
    await page.goto('/')
  })

  test('uses the browser language and sends the highlighted suggestion to Google', async ({ page }) => {
    const requests = []
    await page.route(googleSuggestions, async (route) => {
      requests.push(new URL(route.request().url()))
      await returnSuggestions(route, ['東京 天気'])
    })
    await page.route('https://www.google.com/search?*', route => route.fulfill({ body: 'Destination' }))
    await page.getByRole('combobox', { name: 'Destination' }).selectOption('google')
    const query = page.getByRole('combobox', { name: 'Search Google' })
    const language = await page.evaluate(() => navigator.language)
    expect(language).toMatch(/^ja(?:-|$)/i)
    await query.fill('東京')
    const option = page.getByRole('option', { name: '東京 天気' })
    await expect(option).toBeVisible()
    expect(requests.map(url => [url.searchParams.get('q'), url.searchParams.get('hl')])).toEqual([['東京', language]])
    await expect(option).toHaveAttribute('aria-selected', 'false')
    await query.press('ArrowDown')
    await expect(option).toHaveAttribute('aria-selected', 'true')
    await query.press('Enter')
    await expect(page).toHaveURL(url => url.origin === 'https://www.google.com' && url.searchParams.get('q') === '東京 天気')
  })

  test('keeps commands, bookmark shortcuts, and unfinished IME input out of suggestion requests', async ({ page }) => {
    const requests = []
    await page.route(googleSuggestions, async (route) => {
      requests.push(new URL(route.request().url()).searchParams.get('q'))
      await returnSuggestions(route, ['动画'])
    })
    await page.route('https://chatgpt.com/**', route => route.fulfill({ body: 'Destination' }))
    const query = page.getByRole('combobox', { name: 'Ask ChatGPT' })
    await query.fill('@typ')
    await expect(page.getByRole('option', { name: /TypeScript/ })).toBeVisible()
    await page.waitForTimeout(350)
    await query.fill('/settings')
    await expect(page.getByRole('option', { name: /\/settings/ })).toBeVisible()
    await page.waitForTimeout(350)
    await query.fill('docs.example.org/private?token=demo')
    await page.waitForTimeout(350)
    await query.dispatchEvent('compositionstart')
    await query.fill('动')
    await page.waitForTimeout(350)
    expect(requests).toEqual([])
    await query.dispatchEvent('compositionend')
    await expect(page.getByRole('option', { name: '动画' })).toBeVisible()
    expect(requests).toEqual(['动'])
    await query.press('Enter')
    await expect(page).toHaveURL(url => url.origin === 'https://chatgpt.com' && url.searchParams.get('q') === '动')
  })

  test('removes an outdated request when the query changes or suggestions close', async ({ page }) => {
    const held = Promise.withResolvers()
    const release = Promise.withResolvers()
    await page.route(googleSuggestions, async (route) => {
      if (new URL(route.request().url()).searchParams.get('q') === 'typ') {
        held.resolve()
        await release.promise
        await route.abort()
      }
      else {
        await returnSuggestions(route, ['tea brewing'])
      }
    })
    const query = page.getByRole('combobox', { name: 'Ask ChatGPT' })
    const sandbox = page.locator('iframe[sandbox="allow-scripts"]')
    try {
      await query.fill('typ')
      await held.promise
      await expect(sandbox).toHaveCount(1)
      await query.fill('tea')
      await expect(sandbox).toHaveCount(0)
      release.resolve()
      await expect(page.getByRole('option', { name: 'tea brewing' })).toBeVisible()
      await query.press('Escape')
      await expect(page.getByRole('listbox')).toBeHidden()
      await expect(sandbox).toHaveCount(0)
    }
    finally {
      release.resolve()
    }
  })

  test('keeps ordinary submission available when Google suggestions fail', async ({ page }) => {
    await page.route(googleSuggestions, route => route.abort())
    await page.route('https://chatgpt.com/**', route => route.fulfill({ body: 'Destination' }))
    const query = page.getByRole('combobox', { name: 'Ask ChatGPT' })
    await Promise.all([page.waitForRequest(googleSuggestions), query.fill('weather')])
    await expect(page.locator('iframe[sandbox="allow-scripts"]')).toHaveCount(0)
    await expect(page.getByRole('listbox')).toBeHidden()
    await query.press('Enter')
    await expect(page).toHaveURL(url => url.origin === 'https://chatgpt.com' && url.searchParams.get('q') === 'weather')
  })
})
