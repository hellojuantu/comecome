import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium, expect } from '@playwright/test'
import { startTestCompanion } from '../support/http-server.mjs'

const { values } = parseArgs({
  options: {
    capture: { type: 'string' }, narrow: { type: 'boolean' }, dark: { type: 'boolean' },
  },
})
const desktop = { width: 1280, height: 850 }
const narrow = { width: 390, height: 800 }

async function openMenu(browser, origin, query, viewport, colorScheme) {
  const page = await browser.newPage({ viewport, colorScheme, locale: 'zh-CN' })
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort())
  await page.clock.setFixedTime(new Date('2026-11-29T10:24:00'))
  await page.goto(origin)
  const input = page.getByRole('search').getByRole('combobox', { name: '问 ChatGPT' })
  await input.fill(query)
  if (query === '/')
    await input.press('ArrowDown')
  const selected = page.getByRole('listbox').getByRole('option', { selected: true })
  await expect(selected).toBeVisible()
  await page.getByRole('listbox').evaluate(async (list) => {
    for (const img of list.querySelectorAll('img')) {
      if (img.getBoundingClientRect().top < list.getBoundingClientRect().bottom)
        await img.decode()
    }
  })
  return page
}

const directory = await mkdtemp(join(tmpdir(), 'c2tab-launcher-'))
let browser
let server
try {
  server = await startTestCompanion({ file: join(directory, 'catalog.sqlite') })
  browser = await chromium.launch({ headless: Boolean(values.capture) })
  const pages = []
  const figures = []
  const sizes = values.capture ? [desktop, narrow] : [values.narrow ? narrow : desktop]
  const appearances = values.capture ? ['light', 'dark'] : [values.dark ? 'dark' : 'light']
  if (values.capture)
    await mkdir(resolve(values.capture), { recursive: true })
  for (const viewport of sizes) {
    for (const colorScheme of appearances) {
      for (const query of ['/', '@']) {
        const page = await openMenu(browser, server.origin, query, viewport, colorScheme)
        if (values.capture) {
          const name = query === '/' ? 'commands' : 'bookmarks'
          const file = `${name}-${viewport.width}-${colorScheme}.png`
          const caption = `${query} 菜单 · ${viewport.width}px · ${colorScheme === 'dark' ? '深色' : '浅色'}`
          await page.screenshot({ path: resolve(values.capture, file), animations: 'disabled' })
          figures.push(`<figure><figcaption>${caption}</figcaption><a href="${file}"><img src="${file}" alt="${caption}"></a></figure>`)
          await page.close()
        }
        else {
          pages.push(page)
        }
      }
    }
  }
  if (values.capture) {
    await writeFile(resolve(values.capture, 'index.html'), `<!doctype html><html lang="zh-CN">
      <meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
      <title>C2Tab 首页候选菜单</title>
      <style>body{font:16px/1.5 system-ui,sans-serif;max-width:1320px;margin:auto;padding:24px;background:#f5f5f5;color:#202126}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,420px),1fr));gap:24px}figure{margin:0}figcaption{margin-bottom:6px}img{display:block;max-width:100%;height:auto;border-radius:8px}</style>
      <h1>首页候选菜单</h1><main>${figures.join('')}</main></html>`)
  }
  if (pages.length) {
    await pages[0].bringToFront()
    console.log('已打开 / 和 @ 菜单。关闭两个窗口即可退出。')
    await Promise.all(pages.map(page => page.waitForEvent('close', { timeout: 0 })))
  }
}
finally {
  await browser?.close()
  await server?.close()
  await rm(directory, { recursive: true, force: true })
}
