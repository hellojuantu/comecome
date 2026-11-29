import { execFile } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { test as base, expect } from '@playwright/test'
import { startTestCompanion } from '../support/http-server.mjs'
import { readBrowserState, watchWrites } from './support/browser-state.mjs'

const clientId = 'drive-tests.apps.googleusercontent.com'
const scope = 'https://www.googleapis.com/auth/drive.appdata'
const fileId = 'private-backup'
const test = base.extend({
  driveOrigin: [async ({ browserName }, use) => {
    const folder = await mkdtemp(join(tmpdir(), `c2tab-drive-${browserName}-`))
    let server
    try {
      const root = join(folder, 'dist')
      const vite = fileURLToPath(new URL('../../node_modules/vite/bin/vite.js', import.meta.url))
      await promisify(execFile)(process.execPath, [vite, 'build', '--outDir', root, '--logLevel', 'error'], {
        env: { ...process.env, VITE_GOOGLE_DRIVE_CLIENT_ID: clientId },
      })
      server = await startTestCompanion({ root, file: join(folder, 'catalog.sqlite') })
      await use(server.origin)
    }
    finally {
      await server?.close()
      await rm(folder, { recursive: true, force: true })
    }
  }, { scope: 'worker', timeout: 60000 }],
})

const existingBackup = {
  version: 2,
  settings: { locale: 'en', theme: 'VastOcean', catalogSource: 'custom' },
  data: [{
    id: 10,
    name: 'Research',
    groupList: [{
      id: 11, name: 'Docs', siteList: [{ id: 12, name: 'Remote notes', url: 'https://notes.example/' }],
    }],
  }],
}

async function stubDrive(context, backup) {
  const drive = {
    backup,
    version: 1,
    requests: 0,
    changeDuringDownload: false,
    uploads: [],
    uploadError: null,
  }
  await context.route('https://accounts.google.com/gsi/client', route => route.fulfill({
    contentType: 'application/javascript',
    body: `window.google = { accounts: { oauth2: { initTokenClient(options) {
      return { requestAccessToken() {
        window.driveConsent = { clientId: options.client_id, scope: options.scope, includeGranted: options.include_granted_scopes };
        options.callback(window.denyConsent ? { error: 'access_denied' } : { access_token: 'test-drive-token' });
      } };
    } } } };`,
  }))
  await context.route('https://www.googleapis.com/**', (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const method = request.method()
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,PUT,OPTIONS' }
    const respond = (status, json) => route.fulfill({ status, headers, json })
    if (method === 'OPTIONS')
      return route.fulfill({ status: 204, headers })
    drive.requests++
    expect(request.headers().authorization).toBe('Bearer test-drive-token')
    const meta = { id: fileId, etag: `"v${drive.version}"` }
    if (url.pathname === '/drive/v2/files' && method === 'GET') {
      expect(url.searchParams.get('spaces')).toBe('appDataFolder')
      return respond(200, { items: drive.backup ? [meta] : [] })
    }
    if (url.pathname === `/drive/v2/files/${fileId}` && method === 'GET') {
      if (url.searchParams.get('alt') !== 'media')
        return respond(200, meta)
      if (drive.changeDuringDownload)
        drive.version++
      return respond(request.headers()['if-match'] ? 412 : 200, drive.backup)
    }
    if (drive.uploadError)
      return respond(drive.uploadError, {})
    let next
    if (method === 'POST' && url.pathname === '/upload/drive/v2/files') {
      expect(url.searchParams.get('uploadType')).toBe('multipart')
      const boundary = request.headers()['content-type'].split('boundary=')[1]
      const parts = request.postData().split(`--${boundary}`).slice(1, -1).map(part => JSON.parse(part.split('\r\n\r\n')[1]))
      expect(parts[0]).toMatchObject({ title: 'c2tab-backup.json', parents: [{ id: 'appDataFolder' }] })
      next = parts[1]
    }
    else if (method === 'PUT' && url.pathname === `/upload/drive/v2/files/${fileId}`) {
      expect(url.searchParams.get('uploadType')).toBe('media')
      if (request.headers()['if-match'] !== meta.etag)
        return respond(412, {})
      next = request.postDataJSON()
    }
    else {
      throw new Error(`Unexpected Drive request: ${method} ${url.pathname}`)
    }
    drive.backup = next
    drive.version++
    drive.uploads.push(method)
    return respond(200, { id: fileId, etag: `"v${drive.version}"` })
  })
  return drive
}

function driveButton(page, name = 'Connect Google Drive') {
  return page.getByRole('button', { name, exact: true })
}

async function createBackup(page, origin) {
  await page.goto(`${origin}/setting`)
  await driveButton(page).click()
  await expect(driveButton(page, 'Disconnect Google Drive')).toHaveAttribute('title', /^Backed up ·/)
}

async function saveBookmarkFromHome(page) {
  await page.getByRole('link', { name: 'Back to home', exact: true }).click()
  const launcher = page.getByRole('search').getByRole('combobox', { name: 'Ask ChatGPT' })
  await launcher.fill('/add https://saved.example/')
  await launcher.press('Enter')
  const editor = page.getByRole('dialog', { name: 'Add bookmark' })
  await editor.getByPlaceholder('Name', { exact: true }).fill('Local notes')
  await editor.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByRole('link', { name: 'Local notes', exact: true })).toBeVisible()
}

test('Drive uses explicit app-data consent and backs up committed changes outside Settings', async ({ page, context, driveOrigin }) => {
  const drive = await stubDrive(context)
  await page.goto(`${driveOrigin}/setting`)
  await expect(driveButton(page)).toBeVisible()
  expect(drive.requests).toBe(0)
  await page.evaluate(() => {
    window.denyConsent = true
  })
  await driveButton(page).click()
  const reconnect = driveButton(page, 'Reconnect Google Drive')
  await expect(reconnect).toBeVisible()
  expect(drive.requests).toBe(0)
  expect(await page.evaluate(() => window.driveConsent)).toEqual({ clientId, scope, includeGranted: false })
  await page.evaluate(() => {
    window.denyConsent = false
  })
  await reconnect.click()
  await expect(driveButton(page, 'Disconnect Google Drive')).toHaveAttribute('title', /^Backed up ·/)
  expect(drive.backup).toMatchObject({ version: 2, data: null, settings: { catalogSource: 'global' } })
  await saveBookmarkFromHome(page)
  await expect.poll(() => drive.backup.data).toEqual([expect.objectContaining({
    groupList: [expect.objectContaining({ siteList: [expect.objectContaining({ name: 'Local notes', url: 'https://saved.example/' })] })],
  })])
  await page.getByRole('link', { name: 'Settings', exact: true }).click()
  await page.getByLabel('Theme palette').selectOption('EarlySpring')
  await expect.poll(() => drive.backup.settings.theme).toBe('EarlySpring')
  expect(drive.uploads).toEqual(['POST', 'PUT', 'PUT'])
})

test('a fresh browser can decline or accept the existing Drive backup without uploading', async ({ page, context, driveOrigin }) => {
  const drive = await stubDrive(context, existingBackup)
  await page.goto(`${driveOrigin}/setting`)
  const localBefore = await readBrowserState(page)
  const writeCount = await watchWrites(page)
  page.once('dialog', dialog => dialog.dismiss())
  await driveButton(page).click()
  await expect(driveButton(page)).toBeEnabled()
  expect(await readBrowserState(page)).toEqual(localBefore)
  expect(await writeCount()).toBe(0)
  expect(drive.uploads).toEqual([])

  page.once('dialog', dialog => dialog.accept())
  await driveButton(page).click()
  await expect(driveButton(page, 'Disconnect Google Drive')).toHaveAttribute('title', 'Connected. Your backup is up to date.')
  const restored = await readBrowserState(page)
  expect(JSON.parse(restored.catalog)).toEqual(existingBackup.data)
  expect(JSON.parse(restored.settings)).toMatchObject(existingBackup.settings)
  await page.getByRole('link', { name: 'Back to home', exact: true }).click()
  await expect(page.getByRole('link', { name: 'Remote notes' })).toHaveAttribute('href', 'https://notes.example/')
  expect(drive.uploads).toEqual([])
})

for (const [failure, action] of [['auth', 'Reconnect Google Drive'], ['conflict', 'Review cloud backup'], ['network', 'Retry backup']]) {
  test(`Drive preserves cloud and local edits after ${failure} errors`, async ({ page, context, driveOrigin }) => {
    const drive = await stubDrive(context)
    await createBackup(page, driveOrigin)
    if (failure === 'conflict') {
      drive.backup = existingBackup
      drive.version++
    }
    else {
      drive.uploadError = failure === 'auth' ? 401 : 503
    }
    const cloudBefore = drive.backup
    await saveBookmarkFromHome(page)
    if (failure === 'network')
      await expect(page.getByText('Could not reach Google Drive.')).toBeVisible()
    await page.getByRole('link', { name: 'Settings', exact: true }).click()
    const retry = driveButton(page, action)
    await expect(retry).toBeVisible()
    expect(drive.uploads).toEqual(['POST'])
    expect(drive.backup).toEqual(cloudBefore)
    const local = await readBrowserState(page)
    expect(JSON.parse(local.catalog)[0].groupList[0].siteList[0].name).toBe('Local notes')
    drive.uploadError = null
    if (failure !== 'conflict') {
      await retry.click()
      await expect(driveButton(page, 'Disconnect Google Drive')).toHaveAttribute('title', /^Backed up ·/)
      expect(drive.backup.data).toEqual(JSON.parse(local.catalog))
      expect(drive.uploads).toEqual(['POST', 'PUT'])
    }
    else {
      page.once('dialog', dialog => dialog.dismiss())
      await retry.click()
      await expect(driveButton(page, 'Resume Google Drive backup')).toBeVisible()
      expect(await readBrowserState(page)).toEqual(local)
      expect(drive.backup).toEqual(cloudBefore)
      expect(drive.uploads).toEqual(['POST'])
    }
  })
}

test('a cloud revision change during download never applies the file or uploads local data', async ({ page, context, driveOrigin }) => {
  const drive = await stubDrive(context, existingBackup)
  drive.changeDuringDownload = true
  await page.goto(`${driveOrigin}/setting`)
  const local = await readBrowserState(page)
  await driveButton(page).click()
  await expect(driveButton(page, 'Review cloud backup')).toBeVisible()
  expect(await readBrowserState(page)).toEqual(local)
  expect(drive.uploads).toEqual([])
})

test('Drive distinguishes a live session, a returning browser and an explicit disconnect', async ({ page, context, driveOrigin }) => {
  const drive = await stubDrive(context)
  await createBackup(page, driveOrigin)
  await page.getByRole('link', { name: 'Back', exact: true }).click()
  const indicator = page.getByRole('button', { name: 'Backed up to Google Drive', exact: true })
  await indicator.click()
  await expect(page.getByText('Backed up to Google Drive', { exact: true })).toBeVisible()
  await page.getByRole('link', { name: 'Settings', exact: true }).click()
  await expect(driveButton(page, 'Disconnect Google Drive')).toBeVisible()
  const requests = drive.requests
  const other = await context.newPage()
  await other.goto(driveOrigin)
  await other.getByRole('button', { name: 'Backup paused' }).click()
  await other.getByRole('link', { name: 'Open backup settings' }).click()
  await expect(driveButton(other, 'Resume Google Drive backup')).toBeVisible()
  await page.reload()
  const resume = driveButton(page, 'Resume Google Drive backup')
  await expect(resume).toBeVisible()
  expect(drive.requests).toBe(requests)
  await resume.click()
  await driveButton(page, 'Disconnect Google Drive').click()
  await expect(driveButton(page)).toBeVisible()
  await other.reload()
  await expect(driveButton(other)).toBeVisible()
  expect(drive.uploads).toEqual(['POST'])
})
