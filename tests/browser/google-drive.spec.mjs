import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test as base, expect } from '@playwright/test'
import { normalizeSettings } from '../../src/domain/settings.ts'
import { startBuiltTestSite } from '../support/http-server.mjs'
import { failNextStorageWrite, readBrowserState, writeBrowserState } from './support/browser-state.mjs'
import { stubDrive } from './support/google-drive.mjs'

const clientId = 'drive-tests.apps.googleusercontent.com'
const scope = 'https://www.googleapis.com/auth/drive.appdata'
function driveTests(offlineAuthorization) {
  return base.extend({
    driveOrigin: [async ({ browserName }, use) => {
      const folder = await mkdtemp(join(tmpdir(), `c2tab-drive-${browserName}-`))
      let server
      try {
        server = await startBuiltTestSite(folder, { clientId, offlineDrive: offlineAuthorization })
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
  syncWrites: {},
  version: 2,
  settings: normalizeSettings({ locale: 'en', theme: 'VastOcean' }),
  data: [{
    id: 10,
    name: 'Research',
    groupList: [{
      id: 11, name: 'Docs', siteList: [{ id: 12, name: 'Remote notes', url: 'https://notes.example/' }],
    }],
  }],
}

function driveButton(page, name = 'Connect') {
  return page.getByRole('button', { name, exact: true })
}

async function openRecoveryAction(page, status = 'Sync paused') {
  await page.getByRole('button', { name: status, exact: true }).click()
  const details = page.getByRole('group', { name: 'Google Drive', exact: true })
  await expect(details.getByText('Google Drive', { exact: true })).toBeVisible()
  const action = status === 'Sync failed' ? 'Retry' : 'Resume syncing'
  await expect(details.getByRole('button')).toHaveText([action])
  return details.getByRole('button', { name: action, exact: true })
}

async function pauseFromHome(page) {
  await driveButton(page, 'Synced').click()
  const details = page.getByRole('group', { name: 'Google Drive', exact: true })
  await expect(details.getByRole('button')).toHaveText(['Pause syncing'])
  await details.getByRole('button', { name: 'Pause syncing' }).click()
  await expect(details.getByRole('button')).toHaveText(['Resume syncing'])
}

async function recoverFromSettings(page, status = 'Sync paused') {
  await page.getByRole('link', { name: 'Back to home', exact: true }).click()
  await (await openRecoveryAction(page, status)).click()
}

async function chooseDisconnect(page, accept) {
  const trigger = page.getByRole('group', { name: 'Google Drive sync' }).getByRole('button', { name: 'Disconnect' })
  await trigger.click()
  const dialog = page.getByRole('dialog', { name: 'Disconnect Google Drive sync?' })
  await expect(dialog).toHaveAccessibleDescription('This browser will stop syncing. Your local bookmarks and the file in Drive will be kept.')
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused()
  if (accept) {
    await dialog.getByRole('button', { name: 'Disconnect' }).click()
  }
  else {
    await page.keyboard.press('Escape')
    await expect(trigger).toBeFocused()
  }
  await expect(dialog).toBeHidden()
}

async function createBackup(page, origin) {
  await page.goto(`${origin}/setting`)
  const controls = page.getByRole('group', { name: 'Google Drive sync' })
  await expect(controls.getByRole('button')).toHaveText(['Connect'])
  await driveButton(page).click()
  await expect(driveButton(page, 'Disconnect')).toHaveAttribute('title', /^Last cloud update ·/)
  await expect(controls.getByRole('button')).toHaveText(['Disconnect'])
}

async function saveBookmarkFromHome(page, name = 'Local notes', url = 'https://saved.example/') {
  await page.getByRole('link', { name: 'Back to home', exact: true }).click()
  const launcher = page.getByRole('search').getByRole('combobox', { name: 'Ask ChatGPT' })
  await launcher.fill(`/add ${url}`)
  await launcher.press('Enter')
  const editor = page.getByRole('dialog', { name: 'Add bookmark' })
  await editor.getByPlaceholder('Name', { exact: true }).fill(name)
  await editor.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByRole('link', { name, exact: true })).toBeVisible()
}

test('the unconnected cloud shows a tooltip on hover and keyboard focus', async ({ page, driveOrigin }) => {
  await page.goto(driveOrigin)
  const cloud = driveButton(page, 'Connect Google Drive')
  const tooltip = page.getByRole('tooltip')
  await expect(tooltip).toBeHidden()
  await cloud.hover()
  await expect(tooltip).toHaveText('Connect Google Drive')
  await page.mouse.move(0, 0)
  await expect(tooltip).toBeHidden()

  await page.getByRole('link', { name: 'C2Tab', exact: true }).focus()
  await page.keyboard.press('Tab')
  await expect(cloud).toBeFocused()
  await expect(tooltip).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(tooltip).toBeHidden()
  await expect(cloud).toBeFocused()
})

test.describe('mobile Drive', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 320, height: 680 } })

  test('the homepage cloud icon connects Drive after an explicit tap', async ({ page, context, driveOrigin }) => {
    const drive = await stubDrive(context)
    await page.goto(driveOrigin)
    const connect = driveButton(page, 'Connect Google Drive')
    await expect(connect).toBeVisible()
    await expect(connect).toHaveText('')
    const { width, height } = await connect.boundingBox()
    expect(Math.min(width, height)).toBeGreaterThanOrEqual(44)
    expect(drive.requests).toBe(0)
    expect(await page.evaluate(() => window.driveConsent)).toBeUndefined()

    await connect.tap()
    await expect(driveButton(page, 'Synced')).toBeVisible()
    await expect(page.getByRole('tooltip')).toBeHidden()
    expect(await page.evaluate(() => window.driveConsent)).toEqual({ clientId, scope, includeGranted: false })
  })
})

test('Drive uses explicit app-data consent and backs up committed changes outside Settings', async ({ page, context, driveOrigin }) => {
  const drive = await stubDrive(context)
  await page.goto(`${driveOrigin}/setting`)
  await expect(driveButton(page)).toBeVisible()
  expect(drive.requests).toBe(0)
  await page.evaluate(() => {
    window.denyConsent = true
  })
  await driveButton(page).click()
  const connect = driveButton(page)
  await expect(connect).toHaveAttribute('title', /authorization is required/)
  expect(drive.requests).toBe(0)
  expect(await page.evaluate(() => window.driveConsent)).toEqual({ clientId, scope, includeGranted: false })
  await page.evaluate(() => {
    window.denyConsent = false
  })
  await connect.click()
  await expect(driveButton(page, 'Disconnect')).toHaveAttribute('title', /^Last cloud update ·/)
  expect(drive.backup).toMatchObject({ version: 2, data: null })
  await saveBookmarkFromHome(page)
  await expect.poll(() => drive.backup.data?.at(-1)).toMatchObject({
    enName: 'Quick saves',
    groupList: [{ siteList: [{ name: 'Local notes', url: 'https://saved.example/' }] }],
  })
  expect(drive.backup.data[0].enName).toBe('Everyday')
  await page.getByRole('link', { name: 'Settings', exact: true }).click()
  await page.getByLabel('Theme palette').selectOption('EarlySpring')
  await expect.poll(() => drive.backup.settings.theme).toBe('EarlySpring')
  expect(drive.uploads).toEqual(['POST', 'PUT', 'PUT'])
})

test('an empty device pulls an existing Drive catalog without a write or a restore prompt', async ({ page, context, driveOrigin }) => {
  const drive = await stubDrive(context, existingBackup)
  await page.goto(`${driveOrigin}/setting`)
  await driveButton(page).click()
  await expect(driveButton(page, 'Disconnect')).toBeEnabled()
  const restored = await readBrowserState(page)
  expect(JSON.parse(restored.catalog)).toEqual(existingBackup.data)
  expect(JSON.parse(restored.settings)).toMatchObject(existingBackup.settings)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(drive.uploads).toEqual([])
})

test('a manual export in place of a private sync file never becomes a fresh sync baseline', async ({ page, context, driveOrigin }) => {
  const manualExport = structuredClone(existingBackup)
  delete manualExport.syncWrites
  const drive = await stubDrive(context, manualExport)
  await page.goto(`${driveOrigin}/setting`)
  await driveButton(page).click()
  await expect(driveButton(page, 'Disconnect')).toHaveAttribute('title', 'The Drive file is not a valid C2Tab sync file.')
  expect((await readBrowserState(page)).catalog).toBeNull()
  expect(drive.uploads).toEqual([])
  expect(drive.backup).toEqual(manualExport)
})

for (const damaged of ['local catalog', 'local preferences', 'cloud preferences']) {
  test(`damaged ${damaged} stops synchronization without overwriting the other copy`, async ({ page, context, driveOrigin }) => {
    const drive = await stubDrive(context, existingBackup)
    await connectDevice(page, driveOrigin)
    const localBefore = await readBrowserState(page)
    const cloudBefore = structuredClone(drive.backup)
    if (damaged === 'cloud preferences') {
      delete drive.backup.settings.theme
      drive.version++
    }
    else {
      await writeBrowserState(page, damaged === 'local catalog' ? { catalog: '{bad' } : { settings: '{}' })
    }
    await page.evaluate(() => window.dispatchEvent(new Event('focus')))
    const message = damaged === 'cloud preferences'
      ? 'The Drive file is not a valid C2Tab sync file.'
      : 'Could not read or save your local data.'
    await expect(driveButton(page, 'Disconnect')).toHaveAttribute('title', message)
    expect(drive.putAttempts).toEqual([])
    if (damaged === 'cloud preferences')
      expect((await readBrowserState(page)).settings).toBe(localBefore.settings)
    else
      expect(drive.backup).toEqual(cloudBefore)
  })
}

for (const failure of ['auth', 'network']) {
  test(`Drive preserves edits after ${failure} errors`, async ({ page, context, driveOrigin }) => {
    const drive = await stubDrive(context)
    await createBackup(page, driveOrigin)
    drive.uploadError = failure === 'auth' ? 401 : 503
    await saveBookmarkFromHome(page)
    const retry = await openRecoveryAction(page, failure === 'auth' ? 'Sync paused' : 'Sync failed')
    expect(drive.uploads).toEqual(['POST'])
    const local = JSON.parse((await readBrowserState(page)).catalog)
    expect(local.at(-1).groupList[0].siteList[0].name).toBe('Local notes')
    drive.uploadError = null
    await retry.click()
    await expect.poll(() => drive.backup.data).toEqual(local)
    expect(drive.uploads).toEqual(['POST', 'PUT'])
  })
}

test('Drive rereads a file changed during download before accepting it', async ({ page, context, driveOrigin }) => {
  const drive = await stubDrive(context, existingBackup)
  await context.route('**/drive/v2/files/*?alt=media', async (route) => {
    drive.backup = structuredClone(existingBackup)
    drive.backup.data[0].groupList[0].siteList[0].name = 'Updated during read'
    drive.version++
    await route.fallback()
  }, { times: 1 })
  await page.goto(`${driveOrigin}/setting`)
  await driveButton(page).click()
  await expect(driveButton(page, 'Disconnect')).toBeEnabled()
  expect(JSON.parse((await readBrowserState(page)).catalog)).toEqual(drive.backup.data)
  expect(drive.uploads).toEqual([])
})

test('an unsuccessful first sync offers retry without an invented cloud timestamp', async ({ page, context, driveOrigin }) => {
  const drive = await stubDrive(context)
  drive.uploadError = 503
  await page.goto(`${driveOrigin}/setting`)
  await driveButton(page).click()
  await expect(driveButton(page, 'Disconnect')).toHaveAttribute('title', 'Could not reach Google Drive.')
  await page.getByRole('link', { name: 'Back to home', exact: true }).click()
  const status = driveButton(page, 'Sync failed')
  await status.hover()
  await expect(page.getByRole('tooltip')).toContainText('Could not reach Google Drive.')
  const retry = await openRecoveryAction(page, 'Sync failed')
  await expect(page.getByRole('tooltip')).toBeHidden()
  const details = page.getByRole('group', { name: 'Google Drive', exact: true })
  await expect(details.locator('time')).toHaveCount(0)
  await expect(details.getByText('Last cloud update')).toHaveCount(0)
  drive.uploadError = null
  await retry.click()
  await expect(driveButton(page, 'Synced')).toBeVisible()
})

test('an acknowledged upload without a modification date stays synced until Drive supplies its timestamp', async ({ page, context, driveOrigin }) => {
  const drive = await stubDrive(context)
  await createBackup(page, driveOrigin)
  await context.route('https://www.googleapis.com/upload/**', async (route) => {
    drive.backup = route.request().postDataJSON()
    drive.modifiedDate = undefined
    drive.version++
    await route.fulfill({ json: { id: drive.fileId, etag: `"v${drive.version}"` } })
  }, { times: 1 })
  await page.getByLabel('Theme palette').selectOption('EarlySpring')
  await expect.poll(async () => (await readBrowserState(page)).driveRevision?.etag).toBe('"v3"')
  await page.getByRole('link', { name: 'Back to home', exact: true }).click()
  await driveButton(page, 'Synced').click()
  const details = page.getByRole('group', { name: 'Google Drive', exact: true })
  await expect(details.getByText('Up to date')).toBeVisible()
  await expect(details.locator('time')).toHaveCount(0)
  drive.modifiedDate = '2026-04-22T10:11:12.000Z'
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await expect(details.locator('time')).toHaveAttribute('datetime', drive.modifiedDate)
})

test('popup authorization is reused while valid and renewed only in the tab requesting it', async ({ page, context, driveOrigin }) => {
  await stubDrive(context)
  const start = new Date('2030-01-02T12:00:00Z')
  await page.clock.setFixedTime(start)
  await createBackup(page, driveOrigin)
  await page.getByRole('link', { name: 'Back to home', exact: true }).click()
  const peer = await context.newPage()
  await peer.goto(driveOrigin)
  await (await openRecoveryAction(peer)).click()
  await expect(driveButton(peer, 'Synced')).toBeVisible()

  for (const tab of [page, peer])
    await tab.evaluate(() => { window.driveConsent = null })
  await pauseFromHome(page)
  await expect(driveButton(peer, 'Sync paused')).toBeVisible()
  await driveButton(page, 'Resume syncing').click()
  await expect(driveButton(page, 'Synced')).toBeVisible()
  await expect(driveButton(peer, 'Synced')).toBeVisible()
  for (const tab of [page, peer])
    expect(await tab.evaluate(() => window.driveConsent)).toBeNull()

  await pauseFromHome(peer)
  await expect(driveButton(page, 'Sync paused')).toBeVisible()
  await page.clock.setFixedTime(new Date(start.getTime() + 4000000))
  await driveButton(peer, 'Resume syncing').click()
  await expect(driveButton(peer, 'Synced')).toBeVisible()
  expect(await peer.evaluate(() => window.driveConsent)).toMatchObject({ clientId })
  await expect(driveButton(page, 'Sync paused')).toBeVisible()
  expect(await page.evaluate(() => window.driveConsent)).toBeNull()
  await (await openRecoveryAction(page)).click()
  await expect(driveButton(page, 'Synced')).toBeVisible()
  expect(await page.evaluate(() => window.driveConsent)).toMatchObject({ clientId })
})

test('Drive distinguishes a live session, a returning browser and an explicit disconnect', async ({ page, context, driveOrigin }) => {
  const drive = await stubDrive(context)
  await createBackup(page, driveOrigin)
  await page.getByRole('link', { name: 'Back', exact: true }).click()
  const indicator = page.getByRole('button', { name: 'Synced', exact: true })
  await expect(indicator).toHaveText('')
  await indicator.hover()
  await expect(page.getByRole('tooltip')).toHaveText('Synced')
  await indicator.focus()
  await indicator.press('Enter')
  await expect(page.getByRole('group', { name: 'Google Drive' }).locator('time')).toHaveAttribute('datetime', /^\d{4}-/)
  await page.getByRole('link', { name: 'Settings', exact: true }).click()
  await expect(driveButton(page, 'Disconnect')).toBeVisible()
  const other = await context.newPage()
  await other.goto(driveOrigin)
  const paused = other.getByRole('button', { name: 'Sync paused' })
  await expect(paused).toHaveText('')
  await paused.hover()
  await expect(other.getByRole('tooltip')).toHaveText('Sync paused')
  await expect(await openRecoveryAction(other)).toBeVisible()
  const details = other.getByRole('group', { name: 'Google Drive', exact: true })
  await expect(details.locator('time')).toHaveAttribute('datetime', drive.modifiedDate)
  await expect(details.getByText('Last cloud update', { exact: true })).toBeVisible()
  const rows = await details.locator('.backup-updated > *').evaluateAll(fields => fields.map(field => field.getBoundingClientRect().y))
  expect(rows[0]).toBeCloseTo(rows[1], 1)
  await page.reload()
  await chooseDisconnect(page, true)
  await expect(driveButton(page)).toBeVisible()
  await other.reload()
  await expect(other.getByRole('button', { name: 'Sync paused' })).toHaveCount(0)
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
    await expect(driveButton(page, 'Disconnect')).toHaveAttribute('title', /Could not reach Google Drive/)
    if (local !== 'EarlySpring')
      await theme.selectOption(local)
    await expect.poll(async () => JSON.parse((await readBrowserState(page)).settings).theme).toBe(local)
    if (cloud === 'external') {
      drive.backup.settings.theme = 'EndlessDesert'
      drive.version++
    }
    const beforeRetry = `"v${drive.version}"`
    await recoverFromSettings(page, 'Sync failed')
    await expect(driveButton(page, 'Synced')).toBeVisible()
    const finalTheme = cloud === 'external' ? 'EndlessDesert' : local
    expect(drive.backup.settings.theme).toBe(finalTheme)
    const after = await readBrowserState(page)
    expect(JSON.parse(after.settings).theme).toBe(finalTheme)
    expect(after.driveRevision.etag).toBe(`"v${drive.version}"`)
    const expectedAttempts = [before.etag]
    if (cloud !== 'external' && local !== 'EarlySpring')
      expectedAttempts.push(beforeRetry)
    if (cloud === 'uncommitted')
      expectedAttempts.push('"v3"')
    expect(drive.putAttempts).toEqual(expectedAttempts)
  })
}

async function connectDevice(page, origin) {
  await page.goto(`${origin}/setting`)
  await driveButton(page).click()
  await expect(driveButton(page, 'Disconnect')).toBeEnabled()
  expect((await readBrowserState(page)).driveRevision.etag).toBeTruthy()
}

test('retry preserves a local revert and an independent change from another device', async ({ page, context, browser, driveOrigin }) => {
  const drive = await stubDrive(context)
  await createBackup(page, driveOrigin)
  await context.route('https://www.googleapis.com/upload/**', async (route) => {
    drive.backup = route.request().postDataJSON()
    drive.version++
    await route.abort('failed')
  }, { times: 1 })
  const theme = page.getByLabel('Theme palette')
  await theme.selectOption('EarlySpring')
  await expect(driveButton(page, 'Disconnect')).toHaveAttribute('title', /Could not reach Google Drive/)
  await theme.selectOption('MoonWhite')
  await expect.poll(async () => JSON.parse((await readBrowserState(page)).settings).theme).toBe('MoonWhite')
  const peer = await browser.newContext({ locale: 'en-US' })
  try {
    await stubDrive(peer, undefined, drive)
    const other = await peer.newPage()
    await connectDevice(other, driveOrigin)
    await expect(other.getByLabel('Theme palette')).toHaveValue('EarlySpring')
    await other.getByLabel('Appearance', { exact: true }).selectOption('dark')
    await expect.poll(() => drive.backup.settings.siteStyle).toBe('dark')
  }
  finally {
    await peer.close()
  }
  const etag = `"v${drive.version}"`
  await recoverFromSettings(page, 'Sync failed')
  await expect(driveButton(page, 'Synced')).toBeVisible()
  expect(JSON.parse((await readBrowserState(page)).settings)).toMatchObject({ theme: 'MoonWhite', siteStyle: 'dark' })
  expect(drive.backup.settings).toMatchObject({ theme: 'MoonWhite', siteStyle: 'dark' })
  expect(drive.putAttempts.at(-1)).toBe(etag)
})

test('first quick saves from two disconnected devices share one destination and keep both bookmarks', async ({ page, context, browser, driveOrigin }) => {
  const drive = await stubDrive(context)
  const peer = await browser.newContext({ locale: 'en-US' })
  try {
    await stubDrive(peer, undefined, drive)
    const other = await peer.newPage()
    await page.goto(`${driveOrigin}/setting`)
    await other.goto(`${driveOrigin}/setting`)
    await saveBookmarkFromHome(page, 'Browser docs', 'https://browser.example/')
    await saveBookmarkFromHome(other, 'Editor docs', 'https://editor.example/')
    await connectDevice(page, driveOrigin)
    await connectDevice(other, driveOrigin)
    await page.evaluate(() => window.dispatchEvent(new Event('focus')))
    for (const device of [page, other]) {
      await expect.poll(async () => {
        const tree = JSON.parse((await readBrowserState(device)).catalog)
        return tree.find(category => category.enName === 'Quick saves')?.groupList.flatMap(group => group.siteList.map(site => site.name)).sort()
      }).toEqual(['Browser docs', 'Editor docs'])
    }
  }
  finally {
    await peer.close()
  }
})

test('two devices merge independent preferences and combine a rename with a move', async ({ page, context, browser, driveOrigin }) => {
  const initial = structuredClone(existingBackup)
  initial.data[0].groupList.push({ id: 14, name: 'Later', siteList: [] })
  const drive = await stubDrive(context, initial)
  const laptop = await browser.newContext({ locale: 'en-US' })
  try {
    await stubDrive(laptop, undefined, drive)
    const other = await laptop.newPage()
    await connectDevice(page, driveOrigin)
    await connectDevice(other, driveOrigin)
    await other.reload()
    await other.getByLabel('Appearance', { exact: true }).selectOption('dark')
    await other.getByRole('link', { name: 'Edit bookmarks', exact: true }).click()
    await other.getByRole('button', { name: 'Remote notes', exact: true }).click()
    const editor = other.getByRole('dialog', { name: 'Edit bookmark' })
    await editor.getByPlaceholder('Name', { exact: true }).fill('Revised notes')
    await editor.getByRole('button', { name: 'Apply', exact: true }).click()
    await expect.poll(async () => (await readBrowserState(other)).catalog).toContain('Revised notes')

    await page.getByLabel('Theme palette').selectOption('EarlySpring')
    await expect.poll(() => drive.backup.settings.theme).toBe('EarlySpring')
    const moved = structuredClone(drive.backup.data)
    const bookmark = moved[0].groupList[0].siteList.pop()
    bookmark.favicon = '/notes.png'
    moved[0].groupList[1].siteList.push(bookmark)
    await writeBrowserState(page, { catalog: JSON.stringify(moved) })
    await page.evaluate(() => window.dispatchEvent(new Event('focus')))
    await expect.poll(() => drive.backup.data).toEqual(moved)

    await other.goto(driveOrigin)
    await (await openRecoveryAction(other)).click()
    const merged = structuredClone(moved)
    merged[0].groupList[1].siteList[0].name = 'Revised notes'
    await expect.poll(() => drive.backup.data).toEqual(merged)
    expect(drive.backup.settings).toMatchObject({ theme: 'EarlySpring', siteStyle: 'dark' })
    await page.evaluate(() => window.dispatchEvent(new Event('focus')))
    for (const device of [page, other]) {
      await expect.poll(async () => JSON.parse((await readBrowserState(device)).catalog)).toEqual(merged)
      expect(JSON.parse((await readBrowserState(device)).settings)).toMatchObject(normalizeSettings(drive.backup.settings))
      await expect(device.getByRole('dialog')).toHaveCount(0)
    }
  }
  finally {
    await laptop.close()
  }
})

test('two devices settle concurrent renames and keep genuine edits on either side of a deletion', async ({ page, context, browser, driveOrigin }) => {
  const initial = structuredClone(existingBackup)
  initial.data[0].groupList[0].siteList = ['Title', 'Local deletion', 'Cloud deletion'].map((name, id) => ({
    id, name, url: `https://docs.example/${id}`,
  }))
  const drive = await stubDrive(context, initial)
  const peer = await browser.newContext({ locale: 'en-US' })
  async function edit(device, title, newTitle) {
    await device.getByRole('button', { name: title, exact: true }).click()
    const dialog = device.getByRole('dialog', { name: 'Edit bookmark' })
    const name = dialog.getByPlaceholder('Name', { exact: true })
    await expect(name).toHaveValue(title)
    await expect(dialog).toHaveCSS('opacity', '1')
    if (newTitle) {
      await name.fill(newTitle)
      await dialog.getByRole('button', { name: 'Apply', exact: true }).click()
    }
    else {
      await dialog.getByRole('button', { name: 'Delete', exact: true }).click()
    }
    await expect(dialog).toBeHidden()
    await expect(device.getByRole('button', { name: title, exact: true })).toHaveCount(0)
  }
  try {
    await stubDrive(peer, undefined, drive)
    const other = await peer.newPage()
    await connectDevice(page, driveOrigin)
    await connectDevice(other, driveOrigin)
    await page.reload()
    for (const device of [page, other])
      await device.getByRole('link', { name: 'Edit bookmarks', exact: true }).click()
    await edit(page, 'Title', 'Offline title')
    await edit(page, 'Local deletion')
    await edit(page, 'Cloud deletion', 'Edited locally')
    await edit(other, 'Title', 'Cloud title')
    await edit(other, 'Local deletion', 'Edited remotely')
    await edit(other, 'Cloud deletion')
    await expect.poll(() => drive.backup.data[0].groupList[0].siteList.map(site => site.name)).toEqual(['Cloud title', 'Edited remotely'])
    await page.goto(driveOrigin)
    await (await openRecoveryAction(page)).click()
    const expected = ['Cloud title', 'Edited remotely', 'Edited locally']
    await expect.poll(() => drive.backup.data[0].groupList[0].siteList.map(site => site.name).sort()).toEqual([...expected].sort())
    await other.evaluate(() => window.dispatchEvent(new Event('focus')))
    for (const device of [page, other]) {
      await expect.poll(async () => JSON.parse((await readBrowserState(device)).catalog)[0].groupList[0].siteList).toEqual(drive.backup.data[0].groupList[0].siteList)
      await expect(device.getByRole('dialog')).toHaveCount(0)
    }
  }
  finally {
    await peer.close()
  }
})

test('concurrent edits to the same preferences use the current cloud values without interaction', async ({ page, context, driveOrigin }) => {
  const drive = await stubDrive(context, existingBackup)
  await connectDevice(page, driveOrigin)
  await page.reload()
  await page.getByLabel('Theme palette').selectOption('EarlySpring')
  await page.getByLabel('Appearance', { exact: true }).selectOption('dark')
  await expect.poll(async () => JSON.parse((await readBrowserState(page)).settings).siteStyle).toBe('dark')
  Object.assign(drive.backup.settings, { theme: 'MoonWhite', siteStyle: 'light', iconStyle: 'Gray' })
  drive.version++
  await recoverFromSettings(page)
  await expect(driveButton(page, 'Synced')).toBeVisible()
  await page.getByRole('link', { name: 'Settings', exact: true }).click()
  await expect(page.getByLabel('Theme palette')).toHaveValue('MoonWhite')
  await expect(page.getByLabel('Appearance', { exact: true })).toHaveValue('light')
  expect(drive.putAttempts).toEqual([])
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('a replaced Drive file pauses sync and preserves both catalogs until the user reconnects', async ({ page, context, driveOrigin }) => {
  const drive = await stubDrive(context, existingBackup)
  await connectDevice(page, driveOrigin)
  drive.fileId = 'replacement'
  const previous = structuredClone(drive.backup.data)
  drive.backup.data[0].groupList[0].siteList[0].name = 'New cloud copy'
  drive.version++
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  const disconnect = driveButton(page, 'Disconnect')
  await expect(disconnect).toHaveAttribute('title', /C2Tab couldn’t find the previous sync file/)
  const preferences = page.getByRole('region', { name: 'Preferences', exact: true })
  const controls = preferences.getByRole('group', { name: 'Google Drive sync' })
  await expect(controls.getByRole('button')).toHaveText(['Disconnect'])
  await expect(preferences.getByText('C2Tab couldn’t find the previous sync file in Google Drive. Your bookmarks and settings are still on this device.')).toHaveCount(0)
  for (const width of [320, 390, 1024]) {
    await page.setViewportSize({ width, height: 844 })
    const label = await controls.getByRole('heading').boundingBox()
    const action = await disconnect.boundingBox()
    expect(action.x).toBeGreaterThanOrEqual(label.x + label.width - 1)
    expect(action.x + action.width).toBeLessThanOrEqual(width)
  }
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.reload()
  await expect(disconnect).toHaveAttribute('title', /C2Tab couldn’t find the previous sync file/)
  expect(JSON.parse((await readBrowserState(page)).catalog)).toEqual(previous)
  expect(drive.putAttempts).toEqual([])
  await recoverFromSettings(page)
  await expect(driveButton(page, 'Synced')).toBeVisible()
  await expect.poll(async () => JSON.parse((await readBrowserState(page)).catalog)).toEqual(drive.backup.data)
  expect(drive.backup.data[0].groupList[0].siteList[0].name).toBe('New cloud copy')
  expect(drive.putAttempts).toEqual([])
})

persistentTest.describe('persistent Drive backup', () => {
  const connectRequest = /\/api\/drive\/connect(?:\?|$)/

  async function authorizeDevice(context) {
    const device = { authorized: false, consents: 0, tokens: 0 }
    await context.route(connectRequest, (route) => {
      device.authorized = true
      device.consents++
      const path = new URL(route.request().url()).searchParams.get('return') === 'home' ? '/' : '/setting'
      return route.fulfill({ contentType: 'text/html', body: `<script>location.replace("${path}?drive=connected")</script>` })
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

  persistentTest('Drive authorization starts only on click and returns directly to the homepage', async ({ page, context, driveOrigin }) => {
    await stubDrive(context)
    const device = await authorizeDevice(context)
    await page.goto(driveOrigin)
    const connect = driveButton(page, 'Connect Google Drive')
    await expect(connect).toBeVisible()
    expect(device.consents).toBe(0)
    expect(device.tokens).toBe(0)
    const pages = []
    page.on('framenavigated', (frame) => {
      if (frame === page.mainFrame())
        pages.push(new URL(frame.url()).pathname)
    })
    await connect.click()
    await expect(driveButton(page, 'Synced')).toBeVisible()
    await expect(page).toHaveURL(`${driveOrigin}/`)
    expect(pages).not.toContain('/setting')
    expect(device.consents).toBe(1)
    await page.reload()
    await expect(driveButton(page, 'Synced')).toBeVisible()
    expect(device.consents).toBe(1)
  })

  persistentTest('busy sync animates the home cloud and explains why disconnect is disabled', async ({ page, context, driveOrigin }) => {
    await stubDrive(context)
    await authorizeDevice(context)
    await createBackup(page, driveOrigin)
    const token = Promise.withResolvers()
    const upload = Promise.withResolvers()

    await page.route('**/api/drive/token', async (route) => {
      await token.promise
      await route.fallback()
    }, { times: 1 })
    await page.route('https://www.googleapis.com/upload/**', async (route) => {
      if (route.request().method() === 'PUT')
        await upload.promise
      await route.fallback()
    })

    try {
      await page.emulateMedia({ reducedMotion: 'no-preference' })
      await page.goto(driveOrigin)
      const checking = driveButton(page, 'Checking sync')
      await expect(checking).toBeVisible()
      const animations = button => button.evaluate(element => element.getAnimations({ subtree: true }).length)
      await expect.poll(() => animations(checking)).toBeGreaterThan(0)
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await expect.poll(() => animations(checking)).toBe(0)
      await page.emulateMedia({ reducedMotion: 'no-preference' })

      await page.getByRole('link', { name: 'Settings', exact: true }).click()
      await expect(driveButton(page, 'Checking…')).toBeDisabled()
      token.resolve()
      await expect(driveButton(page, 'Disconnect')).toBeEnabled()

      await page.getByLabel('Theme palette').selectOption('EarlySpring')
      await expect(driveButton(page, 'Syncing…')).toBeDisabled()
      await page.getByRole('link', { name: 'Back to home', exact: true }).click()
      const syncing = driveButton(page, 'Syncing')
      await expect(syncing).toBeVisible()
      await expect.poll(() => animations(syncing)).toBeGreaterThan(0)
      upload.resolve()
      await expect(driveButton(page, 'Synced')).toBeVisible()
    }
    finally {
      token.resolve()
      upload.resolve()
    }
  })

  persistentTest('manual pause survives a reload and a second tab, then merges offline bookmarks with a cloud deletion', async ({ page, context, driveOrigin }) => {
    const drive = await stubDrive(context, existingBackup)
    const device = await authorizeDevice(context)
    await connectDevice(page, driveOrigin)
    await page.getByRole('link', { name: 'Back to home', exact: true }).click()
    const peer = await context.newPage()
    await peer.goto(driveOrigin)
    await expect(driveButton(peer, 'Synced')).toBeVisible()
    const before = await readBrowserState(page)
    await pauseFromHome(page)
    await expect(driveButton(peer, 'Sync paused')).toBeVisible()
    const requests = drive.requests
    const tokens = device.tokens

    await page.reload()
    await expect(driveButton(page, 'Sync paused')).toBeVisible()
    await peer.clock.install()
    await peer.reload()
    await expect(driveButton(peer, 'Sync paused')).toBeVisible()
    await page.getByRole('link', { name: 'Settings', exact: true }).click()
    await expect(page.getByRole('group', { name: 'Google Drive sync' }).getByRole('button')).toHaveText(['Disconnect'])
    await saveBookmarkFromHome(page, 'Written while paused', 'https://paused.example/')
    drive.backup.data[0].groupList[0].siteList = []
    drive.version++
    await peer.evaluate(() => {
      window.dispatchEvent(new Event('online'))
      window.dispatchEvent(new Event('focus'))
    })
    await peer.clock.fastForward(61000)
    await expect(driveButton(peer, 'Sync paused')).toBeVisible()
    expect(drive.requests).toBe(requests)
    expect(device.tokens).toBe(tokens)
    expect(device.authorized).toBe(true)
    expect(drive.uploads).toEqual([])
    expect((await readBrowserState(page)).driveRevision).toEqual(before.driveRevision)

    await (await openRecoveryAction(page)).click()
    await expect(driveButton(page, 'Synced')).toBeVisible()
    const merged = await readBrowserState(page)
    expect(drive.backup.data.flatMap(category => category.groupList.flatMap(group => group.siteList.map(site => site.name)))).toEqual(['Written while paused'])
    expect(JSON.parse(merged.catalog)).toEqual(drive.backup.data)
    expect(merged.driveRevision.id).toBe(before.driveRevision.id)
    expect(merged.driveClient).toBe(before.driveClient)
    expect(device.consents).toBe(1)
    expect(drive.uploads).toEqual(['PUT'])
    await peer.evaluate(() => window.dispatchEvent(new Event('focus')))
    await expect(driveButton(peer, 'Synced')).toBeVisible()
  })

  persistentTest('manual pause during another tab’s upload preserves the pending write and a later local revert', async ({ page, context, driveOrigin }) => {
    const drive = await stubDrive(context, existingBackup)
    await authorizeDevice(context)
    await connectDevice(page, driveOrigin)
    const peer = await context.newPage()
    await peer.goto(driveOrigin)
    await expect(driveButton(peer, 'Synced')).toBeVisible()
    const received = Promise.withResolvers()
    const release = Promise.withResolvers()
    await context.route('https://www.googleapis.com/upload/**', async (route) => {
      received.resolve()
      await release.promise
      await route.fallback()
    }, { times: 1 })
    try {
      await page.getByLabel('Theme palette').selectOption('EarlySpring')
      await received.promise
      const pending = (await readBrowserState(page)).drivePending
      expect(pending).toBeTruthy()
      await pauseFromHome(peer)
      await page.getByLabel('Theme palette').selectOption('VastOcean')
      release.resolve()
      await expect.poll(() => drive.backup.settings.theme).toBe('EarlySpring')
      const after = await readBrowserState(peer)
      expect(after.drivePending).toEqual(pending)
      expect(JSON.parse(after.settings).theme).toBe('VastOcean')
      await peer.reload()
      await (await openRecoveryAction(peer)).click()
      await expect(driveButton(peer, 'Synced')).toBeVisible()
      expect(drive.backup.settings.theme).toBe('VastOcean')
      expect((await readBrowserState(peer)).drivePending).toBeNull()
      expect(drive.uploads).toEqual(['PUT', 'PUT'])
    }
    finally {
      release.resolve()
    }
  })

  persistentTest('returning from Google authorization respects a newer pause in another tab', async ({ page, context, driveOrigin }) => {
    const drive = await stubDrive(context)
    const device = await authorizeDevice(context)
    await createBackup(page, driveOrigin)
    const peer = await context.newPage()
    await peer.goto(driveOrigin)
    await pauseFromHome(peer)
    await page.goto(driveOrigin)

    // Leave this tab at consent while the other tab changes the sync setting.
    await page.route('**/api/drive/token', route => route.fulfill({ status: 401, json: {} }), { times: 1 })
    await page.route(connectRequest, route => route.fulfill({
      contentType: 'text/html', body: `<a href="${route.request().url()}">Complete authorization</a>`,
    }), { times: 1 })
    await (await openRecoveryAction(page)).click()
    const finish = page.getByRole('link', { name: 'Complete authorization' })
    await expect(finish).toBeVisible()
    await driveButton(peer, 'Resume syncing').click()
    await pauseFromHome(peer)
    const requests = drive.requests

    await finish.click()
    await expect(driveButton(page, 'Sync paused')).toBeVisible()
    await expect(page).toHaveURL(`${driveOrigin}/`)
    const resume = await openRecoveryAction(page)
    expect((await readBrowserState(page)).driveStatus).toBe('paused')
    expect(drive.requests).toBe(requests)
    await resume.click()
    await expect(driveButton(page, 'Synced')).toBeVisible()
    await expect(driveButton(peer, 'Synced')).toBeVisible()
    expect(device.consents).toBe(2)
  })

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
    await tomorrow.getByRole('button', { name: 'Synced', exact: true }).click()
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
    await expect(other.getByRole('button', { name: 'Synced' })).toBeVisible()
    await other.getByRole('link', { name: 'Settings', exact: true }).click()
    await other.getByLabel('Theme palette').selectOption('EndlessDesert')
    await expect.poll(() => drive.backup.settings.theme).toBe('EndlessDesert')
    await tomorrow.getByLabel('Theme palette').selectOption('VastOcean')
    await expect.poll(() => drive.backup.settings.theme).toBe('VastOcean')
    await other.getByRole('link', { name: 'Back', exact: true }).click()
    const beforeDisconnect = await readBrowserState(tomorrow)
    const cloud = structuredClone(drive.backup)
    await chooseDisconnect(tomorrow, false)
    expect(device.authorized).toBe(true)
    expect((await readBrowserState(tomorrow)).driveRevision).toEqual(beforeDisconnect.driveRevision)
    expect(drive.backup).toEqual(cloud)
    await chooseDisconnect(tomorrow, true)
    await expect(driveButton(tomorrow)).toBeVisible()
    expect(device.authorized).toBe(false)
    const disconnected = await readBrowserState(tomorrow)
    expect(disconnected.catalog).toBe(beforeDisconnect.catalog)
    expect(disconnected.settings).toBe(beforeDisconnect.settings)
    expect(drive.backup).toEqual(cloud)
    await expect(other.getByRole('button', { name: 'Synced' })).toHaveCount(0)
    await other.reload()
    const afterDisconnect = device.tokens
    await other.getByRole('link', { name: 'Settings', exact: true }).click()
    await expect(driveButton(other)).toBeVisible()
    expect(device.tokens).toBe(afterDisconnect)
    expect(drive.uploads).toEqual(['POST', 'PUT', 'PUT', 'PUT'])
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
      await expect(driveButton(page, 'Disconnect')).toHaveAttribute('title', 'Could not read or save your local data.')
      await page.getByRole('link', { name: 'Back to home', exact: true }).click()
      const retry = await openRecoveryAction(page, 'Sync failed')
      expect(drive.backup.settings.theme).toBe('EarlySpring')
      if (cloud === 'saved by another tab') {
        const other = await context.newPage()
        await other.goto(`${driveOrigin}/setting`)
        await expect(driveButton(other, 'Disconnect')).toBeEnabled()
        await other.getByLabel('Theme palette').selectOption('VastOcean')
        await expect.poll(async () => (await readBrowserState(other)).driveRevision.etag).toBe('"v4"')
        await retry.click()
        await expect(driveButton(page, 'Synced')).toBeVisible()
        expect(drive.backup.settings.theme).toBe('VastOcean')
        expect(JSON.parse((await readBrowserState(page)).settings).theme).toBe('VastOcean')
        expect(drive.putAttempts).toEqual([before.etag, '"v3"'])
        return
      }
      if (cloud === 'unchanged') {
        await retry.click()
        await expect(driveButton(page, 'Synced')).toBeVisible()
        expect((await readBrowserState(page)).driveRevision.etag).toBe(`"v${drive.version}"`)
      }
      else {
        drive.backup.settings.theme = 'EndlessDesert'
        drive.version++
        await retry.click()
        await expect.poll(async () => JSON.parse((await readBrowserState(page)).settings).theme).toBe('EndlessDesert')
        expect((await readBrowserState(page)).driveRevision.etag).toBe(`"v${drive.version}"`)
      }
      expect(drive.putAttempts).toEqual([before.etag])
      expect(JSON.parse((await readBrowserState(page)).settings).theme).toBe(cloud === 'unchanged' ? 'EarlySpring' : 'EndlessDesert')
    })
  }

  persistentTest('revoked permission pauses on the homepage and local edits survive reconnection', async ({ page, context, driveOrigin }) => {
    const drive = await stubDrive(context)
    const device = await authorizeDevice(context)
    await createBackup(page, driveOrigin)
    const receipt = (await readBrowserState(page)).driveRevision
    device.authorized = false
    await page.goto(driveOrigin)
    const paused = page.getByRole('button', { name: 'Sync paused' })
    await expect(paused).toHaveText('')
    await expect(paused).toHaveAccessibleDescription(/Google Drive authorization is required/)
    await page.getByRole('link', { name: 'Settings', exact: true }).click()
    await page.getByLabel('Theme palette').selectOption('EarlySpring')
    expect(drive.uploads).toEqual(['POST'])
    await page.getByRole('link', { name: 'Back to home', exact: true }).click()
    const retry = await openRecoveryAction(page)
    expect((await readBrowserState(page)).driveRevision).toEqual(receipt)
    await retry.click()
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
    await expect(driveButton(page, 'Disconnect')).toHaveAttribute('title', 'Could not reach Google Drive.')
    drive.uploadError = null
    await page.goto(driveOrigin)
    await expect(page.getByRole('button', { name: 'Synced' })).toBeVisible()
    expect(drive.backup.settings.theme).toBe('EarlySpring')
    expect(device.consents).toBe(1)
    expect(drive.uploads).toEqual(['POST', 'PUT'])

    const local = (await readBrowserState(page)).settings
    drive.backup = null
    await page.reload()
    await expect(driveButton(page, 'Sync paused')).toHaveAccessibleDescription(/C2Tab couldn’t find the previous sync file/)
    await openRecoveryAction(page)
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await page.getByRole('link', { name: 'Settings', exact: true }).click()
    await chooseDisconnect(page, false)
    expect(device.authorized).toBe(true)
    await page.reload()
    expect(drive.backup).toBeNull()
    expect((await readBrowserState(page)).settings).toBe(local)
    expect(drive.uploads).toEqual(['POST', 'PUT'])
    await recoverFromSettings(page)
    await expect.poll(() => drive.backup?.settings.theme).toBe('EarlySpring')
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

    await expect(driveButton(returning, 'Disconnect')).toHaveAttribute('title', /^Last cloud update ·/)
    expect(drive.backup.settings.theme).toBe('VastOcean')
    expect((await readBrowserState(returning)).driveRevision.etag).toBe('"v4"')
    expect(drive.putAttempts).toEqual(['"v2"', '"v3"'])
  })

  persistentTest('cancelling OAuth after the Drive file changes keeps the pause until reconnect succeeds', async ({ page, context, driveOrigin }) => {
    const drive = await stubDrive(context, existingBackup)
    const device = await authorizeDevice(context)
    await connectDevice(page, driveOrigin)
    const original = await readBrowserState(page)
    drive.fileId = 'replacement-after-consent'
    drive.backup.data[0].groupList[0].siteList = [{ id: 13, name: 'Replacement note', url: 'https://replacement.example/' }]
    drive.version++
    const replacement = structuredClone(drive.backup)
    const writesBeforePause = [...drive.uploads]
    await page.evaluate(() => window.dispatchEvent(new Event('focus')))
    const pause = 'C2Tab couldn’t find the previous sync file in Google Drive. Your bookmarks and settings are still on this device.'
    const disconnect = driveButton(page, 'Disconnect')
    await expect(disconnect).toHaveAttribute('title', pause)

    device.authorized = false
    await context.route(connectRequest, route => route.fulfill({
      contentType: 'text/html',
      body: '<script>location.replace("/setting?drive=denied")</script>',
    }), { times: 1 })
    await recoverFromSettings(page)
    await expect(page.getByText('Google Drive authorization is required.')).toBeVisible()
    await page.reload()
    await expect(disconnect).toHaveAttribute('title', pause)
    expect(await readBrowserState(page)).toMatchObject({ catalog: original.catalog, driveRevision: original.driveRevision })
    expect(drive.backup).toEqual(replacement)
    expect(drive.uploads).toEqual(writesBeforePause)

    await recoverFromSettings(page)
    await expect(driveButton(page, 'Synced')).toBeVisible()
    await expect(page).toHaveURL(`${driveOrigin}/`)
    await expect.poll(async () => (await readBrowserState(page)).driveRevision?.id).toBe(drive.fileId)
    const titles = drive.backup.data[0].groupList[0].siteList.map(site => site.name)
    expect(titles.sort()).toEqual(['Remote notes', 'Replacement note'])
    expect(JSON.parse((await readBrowserState(page)).catalog)).toEqual(drive.backup.data)
    await page.getByRole('link', { name: 'Settings', exact: true }).click()
    await expect(disconnect).toHaveAttribute('title', /^Last cloud update ·/)
  })
})

test('a timed-out upload cannot land after its local edit has been reverted', async ({ page, context, driveOrigin }) => {
  const drive = await stubDrive(context)
  await createBackup(page, driveOrigin)
  let delayed
  await context.route('https://www.googleapis.com/upload/**', async (route) => {
    delayed = { body: route.request().postDataJSON(), etag: route.request().headers()['if-match'] }
    await route.abort('failed')
  }, { times: 1 })
  const theme = page.getByLabel('Theme palette')
  await theme.selectOption('EarlySpring')
  await expect(driveButton(page, 'Disconnect')).toHaveAttribute('title', /Could not reach Google Drive/)
  await theme.selectOption('MoonWhite')
  await recoverFromSettings(page, 'Sync failed')
  await expect(driveButton(page, 'Synced')).toBeVisible()

  // The server handles the original request after the browser has already retried.
  if (delayed.etag === `"v${drive.version}"`) {
    drive.backup = delayed.body
    drive.version++
  }
  expect(drive.backup.settings.theme).toBe('MoonWhite')
})
