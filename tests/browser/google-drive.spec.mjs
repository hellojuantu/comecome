import { execFile } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { test as base, expect } from '@playwright/test'
import { startTestCompanion } from '../support/http-server.mjs'
import { failNextStorageWrite, readBrowserState, watchWrites, writeBrowserState } from './support/browser-state.mjs'
import { stubDrive } from './support/google-drive.mjs'

const clientId = 'drive-tests.apps.googleusercontent.com'
const scope = 'https://www.googleapis.com/auth/drive.appdata'
function driveTests(offlineAuthorization) {
  return base.extend({
    driveOrigin: [async ({ browserName }, use) => {
      const folder = await mkdtemp(join(tmpdir(), `c2tab-drive-${browserName}-`))
      let server
      try {
        const root = join(folder, 'dist')
        const vite = fileURLToPath(new URL('../../node_modules/vite/bin/vite.js', import.meta.url))
        await promisify(execFile)(process.execPath, [vite, 'build', '--outDir', root, '--logLevel', 'error'], {
          env: { ...process.env, VITE_GOOGLE_DRIVE_CLIENT_ID: clientId, VITE_GOOGLE_DRIVE_OFFLINE: String(offlineAuthorization) },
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
}

const test = driveTests(false)
const persistentTest = driveTests(true)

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
  await driveButton(page, 'Backed up').click()
  await expect(page.getByText('Your backup is up to date.')).toBeVisible()
  await expect(page.getByRole('group', { name: 'Google Drive' }).locator('time')).toHaveCount(0)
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
  const indicator = page.getByRole('button', { name: 'Backed up', exact: true })
  await expect(indicator).toHaveText('')
  await indicator.focus()
  await indicator.press('Enter')
  await expect(page.getByRole('group', { name: 'Google Drive' }).locator('time')).toHaveAttribute('datetime', /^\d{4}-/)
  const receipt = await page.getByRole('group', { name: 'Google Drive' }).locator('time').getAttribute('datetime')
  await page.getByRole('link', { name: 'Settings', exact: true }).click()
  await expect(driveButton(page, 'Disconnect Google Drive')).toBeVisible()
  const requests = drive.requests
  const other = await context.newPage()
  await other.goto(driveOrigin)
  const paused = other.getByRole('button', { name: 'Backup paused' })
  await expect(paused).toHaveText('Backup paused')
  await paused.click()
  await expect(other.getByRole('group', { name: 'Google Drive' }).locator('time')).toHaveAttribute('datetime', receipt)
  await expect(driveButton(other, 'Reconnect Google Drive')).toBeVisible()
  await page.reload()
  const resume = driveButton(page, 'Resume Google Drive backup')
  await expect(resume).toBeVisible()
  expect(drive.requests).toBe(requests)
  await resume.click()
  await driveButton(page, 'Disconnect Google Drive').click()
  await expect(driveButton(page)).toBeVisible()
  await other.reload()
  await expect(other.getByRole('button', { name: 'Backup paused' })).toHaveCount(0)
  expect(drive.uploads).toEqual(['POST'])
})

for (const [cloud, local] of [
  ['committed', 'EarlySpring'], ['committed', 'MoonWhite'], ['committed', 'VastOcean'],
  ['external', 'VastOcean'], ['uncommitted', 'VastOcean'],
]) {
  test(`retry after a lost PUT response with ${cloud} cloud data and local ${local}`, async ({ page, context, driveOrigin }) => {
    const drive = await stubDrive(context)
    await createBackup(page, driveOrigin)
    const before = (await readBrowserState(page)).driveRevision
    await context.route('https://www.googleapis.com/upload/**', async (route) => {
      if (cloud !== 'uncommitted') {
        drive.backup = route.request().postDataJSON()
        drive.version++
      }
      await route.abort('failed')
    }, { times: 1 })
    const theme = page.getByLabel('Theme palette')
    await theme.selectOption('EarlySpring')
    const retry = driveButton(page, 'Retry backup')
    await expect(retry).toBeVisible()
    if (local !== 'EarlySpring')
      await theme.selectOption(local)
    await expect.poll(async () => JSON.parse((await readBrowserState(page)).settings).theme).toBe(local)
    if (cloud === 'external') {
      drive.backup.settings.theme = 'EndlessDesert'
      drive.version++
    }
    const beforeRetry = `"v${drive.version}"`
    await retry.click()
    if (cloud === 'external') {
      await expect(driveButton(page, 'Review cloud backup')).toBeVisible()
      expect(drive.backup.settings.theme).toBe('EndlessDesert')
      expect((await readBrowserState(page)).driveRevision).toEqual(before)
      expect(drive.putAttempts).toEqual([before.etag])
    }
    else {
      await expect(driveButton(page, 'Disconnect Google Drive')).toHaveAttribute('title', /^(Backed up ·|Connected\. Your backup is up to date)/)
      expect(drive.backup.settings.theme).toBe(local)
      expect((await readBrowserState(page)).driveRevision.etag).toBe(`"v${drive.version}"`)
      expect(drive.putAttempts).toEqual(local === 'EarlySpring' ? [before.etag] : [before.etag, beforeRetry])
    }
    expect(JSON.parse((await readBrowserState(page)).settings).theme).toBe(local)
  })
}

persistentTest.describe('persistent Drive backup', () => {
  async function authorizeDevice(context) {
    const device = { authorized: false, consents: 0, tokens: 0 }
    await context.route('**/api/drive/connect', (route) => {
      device.authorized = true
      device.consents++
      return route.fulfill({ contentType: 'text/html', body: '<script>location.replace("/setting?drive=connected")</script>' })
    })
    await context.route('**/api/drive/token', (route) => {
      expect(route.request().method()).toBe('POST')
      if (!device.authorized)
        return route.fulfill({ status: 401, json: {} })
      device.tokens++
      return route.fulfill({ json: { access_token: 'test-drive-token', expires_in: 3600 } })
    })
    await context.route('**/api/drive/disconnect', (route) => {
      expect(route.request().method()).toBe('POST')
      device.authorized = false
      return route.fulfill({ status: 204 })
    })
    return device
  }

  persistentTest('opening the homepage next day resumes automatically and renews before later saves', async ({ page, context, driveOrigin }) => {
    const drive = await stubDrive(context)
    const device = await authorizeDevice(context)
    await createBackup(page, driveOrigin)
    drive.modifiedDate = '2030-01-01T21:38:22.000Z'
    await page.close()
    const tomorrow = await context.newPage()
    const start = new Date('2030-01-02T12:00:00Z')
    await tomorrow.clock.setFixedTime(start)
    const requestsBeforeReload = drive.requests
    await tomorrow.goto(driveOrigin)
    await tomorrow.getByRole('button', { name: 'Backed up', exact: true }).click()
    await expect(tomorrow.getByRole('group', { name: 'Google Drive' }).locator('time')).toHaveAttribute('datetime', drive.modifiedDate)
    expect(device.consents).toBe(1)
    expect(drive.uploads).toEqual(['POST'])
    expect(drive.requests - requestsBeforeReload).toBe(1)
    const tokens = device.tokens
    await tomorrow.clock.setFixedTime(new Date(start.getTime() + 86400000))
    await tomorrow.getByRole('link', { name: 'Settings', exact: true }).click()
    await tomorrow.getByLabel('Theme palette').selectOption('EarlySpring')
    await expect.poll(() => drive.backup.settings.theme).toBe('EarlySpring')
    expect(device.tokens).toBeGreaterThan(tokens)
    expect(device.consents).toBe(1)

    const other = await context.newPage()
    await other.goto(driveOrigin)
    await expect(other.getByRole('button', { name: 'Backed up' })).toBeVisible()
    await other.getByRole('link', { name: 'Settings', exact: true }).click()
    await other.getByLabel('Theme palette').selectOption('EndlessDesert')
    await expect.poll(() => drive.backup.settings.theme).toBe('EndlessDesert')
    await tomorrow.getByLabel('Theme palette').selectOption('VastOcean')
    await expect.poll(() => drive.backup.settings.theme).toBe('VastOcean')
    await other.getByRole('link', { name: 'Back', exact: true }).click()
    await driveButton(tomorrow, 'Disconnect Google Drive').click()
    await expect(driveButton(tomorrow)).toBeVisible()
    await expect(other.getByRole('button', { name: 'Backed up' })).toHaveCount(0)
    await other.reload()
    const afterDisconnect = device.tokens
    await other.getByRole('link', { name: 'Settings', exact: true }).click()
    await expect(driveButton(other)).toBeVisible()
    expect(device.tokens).toBe(afterDisconnect)
    expect(drive.uploads).toEqual(['POST', 'PUT', 'PUT', 'PUT'])
  })

  persistentTest('legacy receipts download once and preserve the last backup time', async ({ page, context, driveOrigin }) => {
    const drive = await stubDrive(context)
    await authorizeDevice(context)
    await createBackup(page, driveOrigin)
    const { driveRevision } = await readBrowserState(page)
    const { id, etag, updatedAt } = driveRevision
    await writeBrowserState(page, { driveRevision: { id, etag, updatedAt } })
    const before = drive.requests
    await page.goto(driveOrigin)
    await expect(driveButton(page, 'Backed up')).toBeVisible()
    expect(drive.requests - before).toBe(3)
    expect((await readBrowserState(page)).driveRevision.updatedAt).toBe(updatedAt)
    const afterMigration = drive.requests
    await page.reload()
    await expect(driveButton(page, 'Backed up')).toBeVisible()
    expect(drive.requests - afterMigration).toBe(1)
    expect(drive.uploads).toEqual(['POST'])
  })

  for (const cloud of ['unchanged', 'edited on another device', 'saved by another tab']) {
    persistentTest(`retry after a failed local receipt with a backup ${cloud}`, async ({ page, context, driveOrigin }) => {
      const drive = await stubDrive(context)
      await authorizeDevice(context)
      await createBackup(page, driveOrigin)
      const before = (await readBrowserState(page)).driveRevision
      await context.route('https://www.googleapis.com/upload/**', async (route) => {
        await failNextStorageWrite(page)
        await route.fallback()
      }, { times: 1 })
      await page.getByLabel('Theme palette').selectOption('EarlySpring')
      const retry = driveButton(page, 'Retry backup')
      await expect(retry).toBeVisible()
      expect(drive.backup.settings.theme).toBe('EarlySpring')
      if (cloud === 'saved by another tab') {
        const other = await context.newPage()
        await other.goto(`${driveOrigin}/setting`)
        await expect(driveButton(other, 'Disconnect Google Drive')).toBeEnabled()
        await other.getByLabel('Theme palette').selectOption('VastOcean')
        await expect.poll(async () => (await readBrowserState(other)).driveRevision.etag).toBe('"v4"')
        await retry.click()
        await expect(driveButton(page, 'Disconnect Google Drive')).toHaveAttribute('title', /^Backed up ·/)
        expect(drive.backup.settings.theme).toBe('VastOcean')
        expect(JSON.parse((await readBrowserState(page)).settings).theme).toBe('VastOcean')
        expect(drive.putAttempts).toEqual([before.etag, '"v3"'])
        return
      }
      if (cloud === 'unchanged') {
        await retry.click()
        await expect(driveButton(page, 'Disconnect Google Drive')).toHaveAttribute('title', /^Backed up ·/)
        expect((await readBrowserState(page)).driveRevision.etag).toBe(`"v${drive.version}"`)
      }
      else {
        drive.backup.settings.theme = 'EndlessDesert'
        drive.version++
        await retry.click()
        await expect(driveButton(page, 'Review cloud backup')).toBeVisible()
        expect((await readBrowserState(page)).driveRevision).toEqual(before)
        expect(drive.backup.settings.theme).toBe('EndlessDesert')
      }
      expect(drive.putAttempts).toEqual([before.etag])
      expect(JSON.parse((await readBrowserState(page)).settings).theme).toBe('EarlySpring')
    })
  }

  persistentTest('a browser previously using temporary authorization requests offline consent only on click', async ({ page, context, driveOrigin }) => {
    const drive = await stubDrive(context, existingBackup)
    const device = await authorizeDevice(context)
    await page.goto(driveOrigin)
    await writeBrowserState(page, { driveUsed: true })
    await page.reload()
    await page.getByRole('button', { name: 'Backup paused' }).click()
    expect(device.consents).toBe(0)
    const before = await readBrowserState(page)
    page.once('dialog', dialog => dialog.dismiss())
    await driveButton(page, 'Reconnect Google Drive').click()
    await expect(driveButton(page, 'Resume Google Drive backup')).toBeVisible()
    expect(await readBrowserState(page)).toEqual(before)
    expect(device.consents).toBe(1)
    expect(drive.uploads).toEqual([])
  })

  persistentTest('revoked permission pauses on the homepage and local edits survive reconnection', async ({ page, context, driveOrigin }) => {
    const drive = await stubDrive(context)
    const device = await authorizeDevice(context)
    await createBackup(page, driveOrigin)
    device.authorized = false
    await page.goto(driveOrigin)
    await expect(page.getByRole('button', { name: 'Backup paused' })).toBeVisible()
    await page.getByRole('link', { name: 'Settings', exact: true }).click()
    await page.getByLabel('Theme palette').selectOption('EarlySpring')
    expect(drive.uploads).toEqual(['POST'])
    await page.getByRole('link', { name: 'Back to home', exact: true }).click()
    await page.getByRole('button', { name: 'Backup paused' }).click()
    await expect(page.getByRole('group', { name: 'Google Drive' }).locator('time')).toBeVisible()
    await driveButton(page, 'Reconnect Google Drive').click()
    await expect.poll(() => drive.backup.settings.theme).toBe('EarlySpring')
    expect(device.consents).toBe(2)
    expect(drive.uploads).toEqual(['POST', 'PUT'])
  })

  persistentTest('reopening uploads pending local edits only against the previously acknowledged cloud revision', async ({ page, context, driveOrigin }) => {
    const drive = await stubDrive(context)
    const device = await authorizeDevice(context)
    await createBackup(page, driveOrigin)
    drive.uploadError = 503
    await page.getByLabel('Theme palette').selectOption('EarlySpring')
    await expect(driveButton(page, 'Retry backup')).toBeVisible()
    drive.uploadError = null
    await page.goto(driveOrigin)
    await expect(page.getByRole('button', { name: 'Backed up' })).toBeVisible()
    expect(drive.backup.settings.theme).toBe('EarlySpring')
    expect(device.consents).toBe(1)
    expect(drive.uploads).toEqual(['POST', 'PUT'])

    drive.backup = null
    await page.reload()
    await page.getByRole('button', { name: 'Backup changed' }).click()
    await page.getByRole('link', { name: 'Review cloud backup' }).click()
    expect(drive.backup).toBeNull()
    await driveButton(page, 'Disconnect Google Drive').click()
    await expect(driveButton(page)).toBeVisible()
    expect(drive.uploads).toEqual(['POST', 'PUT'])
  })

  persistentTest('a changed cloud backup opens for review only on explicit request', async ({ page, context, driveOrigin }) => {
    const drive = await stubDrive(context)
    const device = await authorizeDevice(context)
    await createBackup(page, driveOrigin)
    const local = await readBrowserState(page)
    drive.backup = existingBackup
    drive.version++
    await page.goto(driveOrigin)
    const warning = page.getByRole('button', { name: 'Backup changed' })
    await warning.click()
    await page.getByRole('link', { name: 'Review cloud backup' }).click()
    await expect(driveButton(page, 'Review cloud backup')).toBeVisible()
    expect(await readBrowserState(page)).toEqual(local)
    expect(drive.uploads).toEqual(['POST'])
    expect(device.consents).toBe(1)
  })

  persistentTest('a returning tab uploads its current edit against a receipt advanced during reconnect', async ({ page, context, driveOrigin }) => {
    const drive = await stubDrive(context)
    await authorizeDevice(context)
    await createBackup(page, driveOrigin)
    const returning = await context.newPage()
    const list = 'https://www.googleapis.com/drive/v2/files?**'
    const release = Promise.withResolvers()
    await context.route(list, async (route) => {
      await release.promise
      await route.fallback()
    }, { times: 1 })
    const listing = returning.waitForRequest(list)
    await returning.goto(`${driveOrigin}/setting`)
    await listing
    await page.getByLabel('Theme palette').selectOption('EarlySpring')
    await expect.poll(async () => (await readBrowserState(page)).driveRevision.etag).toBe('"v3"')
    await page.close()
    await returning.getByLabel('Theme palette').selectOption('VastOcean')
    await expect.poll(async () => JSON.parse((await readBrowserState(returning)).settings).theme).toBe('VastOcean')
    release.resolve()

    await expect(driveButton(returning, 'Disconnect Google Drive')).toHaveAttribute('title', /^Backed up ·/)
    expect(drive.backup.settings.theme).toBe('VastOcean')
    expect((await readBrowserState(returning)).driveRevision.etag).toBe('"v4"')
    expect(drive.putAttempts).toEqual(['"v2"', '"v3"'])
  })

  persistentTest('a receipt advanced during a media download lets a returning tab resume', async ({ page, context, driveOrigin }) => {
    const drive = await stubDrive(context)
    await authorizeDevice(context)
    await createBackup(page, driveOrigin)
    const { id, etag, updatedAt } = (await readBrowserState(page)).driveRevision
    await writeBrowserState(page, { driveRevision: { id, etag, updatedAt } })

    const returning = await context.newPage()
    const media = '**/drive/v2/files/*?alt=media'
    const release = Promise.withResolvers()
    await context.route(media, async (route) => {
      await release.promise
      await route.fallback()
    }, { times: 1 })
    const downloading = returning.waitForRequest(media)
    await returning.goto(`${driveOrigin}/setting`)
    await downloading
    try {
      await page.getByLabel('Theme palette').selectOption('EarlySpring')
      await expect.poll(async () => (await readBrowserState(page)).driveRevision.etag).toBe('"v3"')
    }
    finally {
      release.resolve()
    }

    await expect(driveButton(returning, 'Disconnect Google Drive')).toHaveAttribute('title', /^Backed up ·/)
    await expect(returning.getByLabel('Theme palette')).toHaveValue('EarlySpring')
    expect(drive.backup.settings.theme).toBe('EarlySpring')
    expect(drive.putAttempts).toEqual([etag])
  })

  for (const change of ['local bookmark', 'backed-up bookmark', 'external cloud edit']) {
    persistentTest(`an open Restore dialog preserves a newer ${change}`, async ({ page, context, driveOrigin }) => {
      const drive = await stubDrive(context, existingBackup)
      const device = await authorizeDevice(context)
      device.authorized = true
      const other = await context.newPage()
      await Promise.all([page.goto(`${driveOrigin}/setting`), other.goto(`${driveOrigin}/setting`)])
      const pending = page.waitForEvent('dialog')
      const connecting = driveButton(page).click()
      const dialog = await pending
      if (change === 'external cloud edit') {
        drive.backup = structuredClone(existingBackup)
        drive.backup.data[0].groupList[0].siteList[0].name = 'Edited on another device'
        drive.version++
      }
      else {
        if (change === 'backed-up bookmark') {
          other.once('dialog', dialog => dialog.accept())
          await driveButton(other).click()
          await expect(driveButton(other, 'Disconnect Google Drive')).toBeEnabled()
        }
        await saveBookmarkFromHome(other)
        if (change === 'backed-up bookmark')
          await expect.poll(async () => (await readBrowserState(other)).driveRevision?.etag).toBe('"v2"')
      }
      const local = await readBrowserState(other)
      const cloud = structuredClone(drive.backup)
      await dialog.accept()
      await connecting
      await expect(driveButton(page, 'Review cloud backup').or(driveButton(page, 'Disconnect Google Drive')).first()).toBeVisible()

      expect(await readBrowserState(other)).toEqual(local)
      expect(drive.backup).toEqual(cloud)
      expect(drive.putAttempts).toEqual(change === 'backed-up bookmark' ? ['"v1"'] : [])
      if (change !== 'external cloud edit') {
        await other.reload()
        if (change === 'backed-up bookmark')
          await other.getByRole('button', { name: 'Quick saves', exact: true }).click()
        await expect(other.getByRole('link', { name: 'Local notes', exact: true })).toHaveAttribute('href', 'https://saved.example/')
      }
    })
  }
})
