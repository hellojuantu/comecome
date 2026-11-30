import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium, expect } from '@playwright/test'
import { normalizeSettings } from '../../src/domain/settings.ts'
import { readBrowserState } from '../browser/support/browser-state.mjs'
import { stubDrive } from '../browser/support/google-drive.mjs'
import { startBuiltTestSite } from '../support/http-server.mjs'

const statusLabels = {
  disconnected: 'Connect Google Drive',
  checking: 'Checking sync',
  syncing: 'Syncing',
  synced: 'Synced',
  paused: 'Sync paused',
  failed: 'Sync failed',
}
const { values } = parseArgs({ options: { narrow: { type: 'boolean' }, capture: { type: 'string' }, state: { type: 'string' }, settings: { type: 'boolean' } } })
if (values.state && !Object.hasOwn(statusLabels, values.state))
  throw new Error(`Choose a Drive state: ${Object.keys(statusLabels).join(', ')}`)

const desktop = { width: 1280, height: 850 }
const narrow = { width: 360, height: 800 }
const modifiedDate = '2026-01-01T09:00:00.000Z'
const backup = {
  version: 2,
  syncWrites: {},
  settings: normalizeSettings({ locale: 'en' }),
  data: [{
    id: 1,
    name: 'Sample bookmarks',
    groupList: [{
      id: 2,
      name: 'Resources',
      siteList: [
        { id: 3, name: 'Notes', url: 'https://notes.example/' },
        { id: 4, name: 'Documents', url: 'https://docs.example/' },
      ],
    }],
  }],
}

async function openScenario(browser, origin, viewport, state) {
  const touch = viewport === narrow
  const context = await browser.newContext({ locale: 'en-US', viewport, isMobile: touch, hasTouch: touch, serviceWorkers: 'block' })
  // Only this local build and the Drive mock below can receive browser requests.
  await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort())
  const drive = await stubDrive(context, backup)
  drive.modifiedDate = modifiedDate
  await context.route(`${origin}/api/drive/token`, route => route.fulfill({ json: { access_token: 'test-drive-token', expires_in: 3600 } }))
  await context.route(`${origin}/api/drive/disconnect`, route => route.fulfill({ status: 204 }))
  if (state === 'checking' || state === 'syncing') {
    // Keep the held request pending while the preview is open.
    await context.addInitScript(() => {
      AbortSignal.timeout = () => new AbortController().signal
    })
  }
  const page = await context.newPage()
  await page.goto(origin)
  if (state !== 'disconnected') {
    await page.getByRole('button', { name: 'Connect Google Drive', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Synced', exact: true })).toBeVisible()
  }

  if (state === 'checking') {
    await page.route(`${origin}/api/drive/token`, () => {})
    await page.reload()
  }

  if (state === 'paused') {
    const synced = page.getByRole('button', { name: 'Synced', exact: true })
    await synced.click()
    await page.getByRole('button', { name: 'Pause syncing', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Resume syncing', exact: true })).toBeVisible()
    await page.reload()
  }

  if (state === 'syncing' || state === 'failed') {
    if (state === 'syncing') {
      await page.route('https://www.googleapis.com/upload/**', (route) => {
        if (route.request().method() !== 'PUT')
          return route.fallback()
      })
    }
    else {
      drive.uploadError = 503
    }

    const input = page.getByRole('search').getByRole('combobox', { name: 'Ask ChatGPT' })
    await input.fill('/add https://example.com/drive-preview')
    await input.press('Enter')
    const add = page.getByRole('dialog', { name: 'Add bookmark' })
    await add.getByPlaceholder('Name', { exact: true }).fill('Upload preview')
    await Promise.all([
      page.waitForRequest(request => request.method() === 'PUT' && request.url().startsWith('https://www.googleapis.com/upload/')),
      add.getByRole('button', { name: 'Save', exact: true }).click(),
    ])
    await expect(add).toBeHidden()
  }

  const status = page.getByRole('button', { name: statusLabels[state], exact: true })
  await expect(status).toBeVisible()
  await expect(status).toHaveText('')
  return { page, status, touch, drive }
}

async function captureScenario(browser, origin, viewport, paused, output, figures) {
  const { page, status, touch, drive } = await openScenario(browser, origin, viewport, paused ? 'paused' : 'synced')
  const state = paused ? 'Sync paused' : 'Synced'
  const prefix = `${viewport.width}-${paused ? 'paused' : 'synced'}`
  async function capture(filename, caption) {
    const file = `${prefix}-${filename}.png`
    await page.screenshot({ path: join(output, file), animations: 'disabled' })
    figures.push({ file, caption: `${viewport.width}px · ${state} · ${caption}` })
  }
  await page.locator('.daily-bookmark img').evaluate(image => image.decode())
  if (touch) {
    await capture('home', 'Tap the cloud icon for sync details.')
    await status.tap()
  }
  else {
    await status.hover()
    await expect(page.getByRole('tooltip')).toHaveText(state)
    await capture('home', 'Hover over the cloud icon to see the status.')
    await status.click()
  }
  const panel = page.getByRole('group', { name: 'Google Drive', exact: true })
  await expect(page.locator('.n-popover').filter({ has: panel })).toHaveCSS('opacity', '1')
  await expect(panel.getByText('Google Drive', { exact: true })).toBeVisible()
  await expect(panel.locator('time')).toHaveAttribute('datetime', modifiedDate)
  await expect(panel.getByRole('button')).toHaveText([paused ? 'Resume syncing' : 'Pause syncing'])
  await capture('details', paused ? 'Use this menu to resume syncing.' : 'Use this menu to pause syncing.')
  await status.click()
  await page.getByRole('link', { name: 'Settings', exact: true }).click()
  const settings = page.getByRole('group', { name: 'Google Drive sync', exact: true })
  const disconnect = settings.getByRole('button', { name: 'Disconnect', exact: true })
  await expect(settings.getByRole('button')).toHaveText(['Disconnect'])
  await disconnect.scrollIntoViewIfNeeded()
  await capture('settings', 'Drive sync and local backup controls.')
  await disconnect.click()
  const confirmation = page.getByRole('dialog', { name: 'Disconnect Google Drive sync?' })
  await expect(confirmation.getByRole('button', { name: 'Cancel' })).toBeFocused()
  await expect(confirmation).toHaveCSS('opacity', '1')
  await capture('disconnect', 'Confirm or cancel disconnecting this browser.')
  await confirmation.getByRole('button', { name: 'Cancel' }).click()
  await expect(confirmation).toBeHidden()
  if (paused) {
    await page.getByRole('link', { name: 'Back to home', exact: true }).click()
    await status.click()
    await panel.getByRole('button', { name: 'Resume syncing', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Synced', exact: true })).toBeVisible()
    const receipt = await readBrowserState(page)
    expect(receipt.driveRevision.id).toBe(drive.fileId)
    drive.fileId = 'replacement-fixture'
    await page.evaluate(() => window.dispatchEvent(new Event('focus')))
    await expect(status).toHaveAccessibleDescription(/find the previous sync file in Google Drive/)
    await status.click()
    await panel.getByRole('button', { name: 'Resume syncing', exact: true }).click()
    await expect.poll(async () => (await readBrowserState(page)).driveRevision?.id).toBe(drive.fileId)
    await page.getByRole('link', { name: 'Settings', exact: true }).click()
  }
  await disconnect.click()
  await confirmation.getByRole('button', { name: 'Disconnect' }).click()
  await expect(settings.getByRole('button', { name: 'Connect', exact: true })).toBeVisible()
  expect(JSON.parse((await readBrowserState(page)).catalog)).toEqual(backup.data)
  await page.context().close()
}

async function openSettings(page) {
  await page.getByRole('link', { name: 'Settings', exact: true }).click()
  const settings = page.getByRole('group', { name: 'Google Drive sync', exact: true })
  await expect(settings).toBeVisible()
  await settings.evaluate(section => section.scrollIntoView({ block: 'center', behavior: 'instant' }))
  return settings
}

async function captureStatus(browser, origin, viewport, state, output, figures) {
  const { page, status, touch } = await openScenario(browser, origin, viewport, state)
  const prefix = `${viewport.width}-${state}`
  const label = `${viewport.width}px · ${statusLabels[state]}`
  const home = `${prefix}-home.png`
  await page.locator('.daily-bookmark img').evaluate(image => image.decode())
  if (!touch) {
    await status.hover()
    await expect(page.getByRole('tooltip')).toContainText(statusLabels[state])
  }
  await page.screenshot({ path: join(output, home), animations: 'disabled' })
  figures.push({ file: home, caption: `${label} · Home cloud icon.` })
  if (state === 'checking' || state === 'syncing') {
    const settings = await openSettings(page)
    const busyLabel = state === 'checking' ? 'Checking…' : 'Syncing…'
    await expect(settings.getByRole('button', { name: busyLabel, exact: true })).toBeDisabled()
    const file = `${prefix}-settings.png`
    await page.screenshot({ path: join(output, file), animations: 'disabled' })
    figures.push({ file, caption: `${viewport.width}px · Preferences · ${busyLabel}` })
  }
  await page.context().close()
}

function escapeText(text) {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
}

async function captureGallery(browser, origin, output) {
  await mkdir(output, { recursive: true })
  const figures = []
  for (const viewport of [desktop, narrow]) {
    for (const state of values.state ? [values.state] : Object.keys(statusLabels)) {
      if (state === 'synced' || state === 'paused')
        await captureScenario(browser, origin, viewport, state === 'paused', output, figures)
      else
        await captureStatus(browser, origin, viewport, state, output, figures)
    }
  }
  const cards = figures.map(({ file, caption }) => `<figure><a href="${file}"><img src="${file}" alt="${escapeText(caption)}" loading="lazy"></a><figcaption>${escapeText(caption)}</figcaption></figure>`)
  await writeFile(join(output, 'index.html'), `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>C2Tab sync preview</title>
<style>body{font:16px/1.55 system-ui,sans-serif;margin:auto;padding:1.5rem;max-width:84rem;color:#202124}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,24rem),1fr));gap:1.25rem}figure{margin:0}img{display:block;width:100%;height:18rem;object-fit:contain;background:#f4f4f2}figcaption{padding:.5rem 0}</style>
<h1>C2Tab sync preview</h1><p>Select a screenshot to see it at full size. Run <code>npm run preview:drive</code> to try the controls.</p><main>${cards.join('\n')}</main></html>`)
  console.log(join(output, 'index.html'))
}

const folder = await mkdtemp(join(tmpdir(), 'c2tab-drive-preview-'))
let server
let browser
try {
  server = await startBuiltTestSite(folder, { offlineDrive: true })
  browser = await chromium.launch({ headless: Boolean(values.capture) })
  if (values.capture) {
    await captureGallery(browser, server.origin, resolve(values.capture))
  }
  else {
    const pages = []
    for (const state of values.state ? [values.state] : ['synced', 'paused']) {
      const { page } = await openScenario(browser, server.origin, values.narrow ? narrow : desktop, state)
      if (values.settings)
        await openSettings(page)
      pages.push(page)
    }
    await pages[0].bringToFront()
    console.log(values.state ? `Opened the ${values.state} preview. Close the window to exit.` : 'Opened the synced and paused previews. Close both windows to exit.')
    await Promise.all(pages.map(page => page.waitForEvent('close', { timeout: 0 })))
  }
}
finally {
  await browser?.close()
  await server?.close()
  await rm(folder, { recursive: true, force: true })
}
