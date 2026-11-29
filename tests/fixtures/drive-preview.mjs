import { execFile } from 'node:child_process'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs, promisify } from 'node:util'
import { chromium, expect } from '@playwright/test'
import { normalizeSettings } from '../../src/domain/settings.ts'
import { readBrowserState } from '../browser/support/browser-state.mjs'
import { stubDrive } from '../browser/support/google-drive.mjs'
import { startTestCompanion } from '../support/http-server.mjs'

const { values } = parseArgs({ options: { narrow: { type: 'boolean' }, capture: { type: 'string' } } })
const desktop = { width: 1280, height: 850 }
const narrow = { width: 360, height: 800 }
const modifiedDate = '2026-01-01T09:00:00.000Z'
const backup = {
  version: 2,
  syncWrites: {},
  settings: normalizeSettings({ locale: 'zh-CN', catalogSource: 'custom' }),
  data: [{
    id: 1,
    name: '示例收藏',
    groupList: [{
      id: 2,
      name: '资料',
      siteList: [
        { id: 3, name: '示例笔记', url: 'https://notes.example/' },
        { id: 4, name: '示例文档', url: 'https://docs.example/' },
      ],
    }],
  }],
}

async function openScenario(browser, origin, viewport, paused) {
  const touch = viewport === narrow
  const context = await browser.newContext({ locale: 'zh-CN', viewport, isMobile: touch, hasTouch: touch, serviceWorkers: 'block' })
  // Only this local build and the Drive mock below can receive browser requests.
  await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort())
  const drive = await stubDrive(context, backup)
  drive.modifiedDate = modifiedDate
  await context.route(`${origin}/api/drive/token`, route => route.fulfill({ json: { access_token: 'test-drive-token', expires_in: 3600 } }))
  await context.route(`${origin}/api/drive/disconnect`, route => route.fulfill({ status: 204 }))
  const page = await context.newPage()
  await page.goto(`${origin}/setting`)
  await page.getByRole('button', { name: '连接', exact: true }).click()
  await expect.poll(async () => (await readBrowserState(page)).driveRevision?.id).toBe(drive.fileId)
  await page.getByRole('link', { name: '返回首页', exact: true }).click()
  const synced = page.getByRole('button', { name: '已同步', exact: true })
  await expect(synced).toBeVisible()
  if (paused) {
    await synced.click()
    await page.getByRole('button', { name: '暂停同步', exact: true }).click()
    await expect(page.getByRole('button', { name: '恢复同步', exact: true })).toBeVisible()
    await page.reload()
  }
  const status = page.getByRole('button', { name: paused ? '同步已暂停' : '已同步', exact: true })
  await expect(status).toBeVisible()
  await expect(status).toHaveText('')
  return { page, status, touch, drive }
}

async function captureScenario(browser, origin, viewport, paused, output, figures) {
  const { page, status, touch, drive } = await openScenario(browser, origin, viewport, paused)
  const state = paused ? '同步已暂停' : '已同步'
  const prefix = `${viewport.width}-${paused ? 'paused' : 'synced'}`
  async function capture(filename, caption) {
    const file = `${prefix}-${filename}.png`
    await page.screenshot({ path: join(output, file), animations: 'disabled' })
    figures.push({ file, caption: `${viewport.width}px · ${state} · ${caption}` })
  }
  await page.locator('.daily-bookmark img').evaluate(image => image.decode())
  if (touch) {
    await capture('home', '首页。轻点云图标可查看详情。')
    await status.tap()
  }
  else {
    await status.hover()
    const title = await status.getAttribute('title')
    expect(title).toContain(state)
    await capture('home', `首页。悬停提示为「${title}」。`)
    await status.click()
  }
  const panel = page.getByRole('group', { name: 'Google Drive', exact: true })
  await expect(page.locator('.n-popover').filter({ has: panel })).toHaveCSS('opacity', '1')
  await expect(panel.getByText('Google Drive', { exact: true })).toBeVisible()
  await expect(panel.locator('time')).toHaveAttribute('datetime', modifiedDate)
  await expect(panel.getByRole('button')).toHaveText([paused ? '恢复同步' : '暂停同步'])
  await capture('details', paused ? '已主动暂停，可在此恢复同步。' : '已同步，可在此暂停同步。')
  await status.click()
  await page.getByRole('link', { name: '设置', exact: true }).click()
  const settings = page.getByRole('group', { name: 'Google Drive 同步', exact: true })
  const disconnect = settings.getByRole('button', { name: '断开', exact: true })
  await expect(settings.getByRole('button')).toHaveText(['断开'])
  await disconnect.scrollIntoViewIfNeeded()
  const confirmation = page.waitForEvent('dialog').then(async (dialog) => {
    expect(dialog.type()).toBe('confirm')
    const text = dialog.message()
    await dialog.dismiss()
    return text
  })
  await disconnect.click()
  await expect(disconnect).toBeVisible()
  await capture('settings', `设置。点击「断开」时的原生确认文字为「${await confirmation}」。`)
  if (paused) {
    await page.getByRole('link', { name: '返回首页', exact: true }).click()
    await status.click()
    await panel.getByRole('button', { name: '恢复同步', exact: true }).click()
    await expect(page.getByRole('button', { name: '已同步', exact: true })).toBeVisible()
    const receipt = await readBrowserState(page)
    expect(receipt.driveRevision.id).toBe(drive.fileId)
    drive.fileId = 'replacement-fixture'
    await page.evaluate(() => window.dispatchEvent(new Event('focus')))
    await expect(status).toHaveAttribute('title', /云端同步文件已变更/)
    await status.click()
    await panel.getByRole('button', { name: '恢复同步', exact: true }).click()
    await expect.poll(async () => (await readBrowserState(page)).driveRevision?.id).toBe(drive.fileId)
    await page.getByRole('link', { name: '设置', exact: true }).click()
  }
  page.once('dialog', dialog => dialog.accept())
  await disconnect.click()
  await expect(settings.getByRole('button', { name: '连接', exact: true })).toBeVisible()
  expect(JSON.parse((await readBrowserState(page)).catalog)).toEqual(backup.data)
  await page.context().close()
}

function escapeText(text) {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
}

async function captureGallery(browser, origin, output) {
  await mkdir(output, { recursive: true })
  const figures = []
  for (const viewport of [desktop, narrow]) {
    for (const paused of [false, true])
      await captureScenario(browser, origin, viewport, paused, output, figures)
  }
  const cards = figures.map(({ file, caption }) => `<figure><a href="${file}"><img src="${file}" alt="${escapeText(caption)}" loading="lazy"></a><figcaption>${escapeText(caption)}</figcaption></figure>`)
  await writeFile(join(output, 'index.html'), `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>C2Tab 同步预览</title>
<style>body{font:16px/1.55 system-ui,sans-serif;margin:auto;padding:1.5rem;max-width:84rem;color:#202124}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,24rem),1fr));gap:1.25rem}figure{margin:0}img{display:block;width:100%;height:18rem;object-fit:contain;background:#f4f4f2}figcaption{padding:.5rem 0}</style>
<h1>C2Tab 同步预览</h1><p>点击截图可查看原图。图注记录浏览器原生提示和确认框的文字。运行 <code>npm run preview:drive</code> 可操作实际页面。</p><main>${cards.join('\n')}</main></html>`)
  console.log(join(output, 'index.html'))
}

const folder = await mkdtemp(join(tmpdir(), 'c2tab-drive-preview-'))
let server
let browser
try {
  const root = join(folder, 'dist')
  const vite = fileURLToPath(new URL('../../node_modules/vite/bin/vite.js', import.meta.url))
  await promisify(execFile)(process.execPath, [vite, 'build', '--outDir', root, '--logLevel', 'error'], {
    env: { ...process.env, VITE_GOOGLE_DRIVE_OFFLINE: 'true', VITE_GOOGLE_DRIVE_CLIENT_ID: '' },
  })
  server = await startTestCompanion({ root, file: join(folder, 'catalog.sqlite') })
  browser = await chromium.launch({ headless: Boolean(values.capture) })
  if (values.capture) {
    await captureGallery(browser, server.origin, resolve(values.capture))
  }
  else {
    const pages = []
    for (const paused of [false, true]) {
      const { page } = await openScenario(browser, server.origin, values.narrow ? narrow : desktop, paused)
      // Leave the actual browser confirmation open for the person operating this window.
      page.on('dialog', dialog => console.log(dialog.message()))
      pages.push(page)
    }
    await pages[0].bringToFront()
    console.log('已打开「已同步」和「同步已暂停」两个窗口。关闭两个窗口即可退出。')
    await Promise.all(pages.map(page => page.waitForEvent('close', { timeout: 0 })))
  }
}
finally {
  await browser?.close()
  await server?.close()
  await rm(folder, { recursive: true, force: true })
}
