import assert from 'node:assert/strict'
import { globSync, readFileSync } from 'node:fs'
import { sep } from 'node:path'
import { faviconCandidates, siteHost } from '../src/utils/favicon.ts'

const pages = globSync(['*.html', 'zh/*.html']).map(file => readFileSync(file, 'utf8'))
for (const asset of globSync('**/favicon.*', { cwd: 'public' })) {
  const href = `/${asset.split(sep).join('/')}`
  assert.ok(pages.some(html => html.includes(`href="${href}"`)), `No HTML entry links to ${href}`)
}

assert.equal(siteHost('https://www.github.com/path'), 'github.com')
assert.equal(siteHost('github.com'), null)
assert.equal(siteHost('file:///github.com'), null)
assert.equal(siteHost(''), null)

const bundled = faviconCandidates('https://www.github.com/', '')
assert.equal(bundled[0], '/site/github.com.svg')
assert.equal(bundled[1], 'https://0x3.com/icon?host=github.com')
assert.ok(bundled.at(-1).startsWith('https://t3.gstatic.com/faviconV2?'))
assert.equal(bundled.length, 3)

const custom = faviconCandidates('https://github.com/', 'https://example.com/a.png')
assert.equal(custom[0], 'https://example.com/a.png')
assert.equal(custom[1], bundled[0])

const sheets = new Map()
const preset = JSON.parse(readFileSync(new URL('../src/preset.json', import.meta.url)))
const hosts = new Set()
for (const category of preset.data) {
  for (const group of category.groupList) {
    for (const site of group.siteList) {
      const host = siteHost(site.url)
      assert.ok(host, site.url)
      const candidates = faviconCandidates(site.url, site.favicon)
      assert.ok(candidates.length >= 2, site.url)
      const first = candidates[0]
      assert.ok(first.startsWith('/site/'), `Missing bundled icon for ${site.url}`)
      const file = new URL(first, 'https://c2tab.invalid')
      const path = file.pathname
      const fragment = file.hash.slice(1)
      if (!sheets.has(path))
        sheets.set(path, readFileSync(new URL(`../public${path}`, import.meta.url), 'utf8'))
      if (fragment)
        assert.ok(sheets.get(path).includes(`<view id="${fragment}" `), host)
      hosts.add(host)
    }
  }
}

for (const [path, svg] of sheets) {
  const tiles = []
  for (const view of svg.matchAll(/<view id="([^"]+)" viewBox="(\d+) (\d+) (\d+) (\d+)"\/>/g)) {
    const [x, y, width, height] = view.slice(2).map(Number)
    for (const tile of tiles) {
      const hasGap = x > tile.right || x + width < tile.x || y > tile.bottom || y + height < tile.y
      assert.ok(hasGap, `Adjacent favicon artwork can bleed between ${view[1]} and ${tile.host} in ${path}`)
    }
    tiles.push({ host: view[1], x, y, right: x + width, bottom: y + height })
  }
  assert.equal(tiles.length, (svg.match(/<view\b/g) ?? []).length, `Unreadable favicon view in ${path}`)
}

console.log(`Bundled icons verified for ${hosts.size} preset hosts.`)

const deployment = process.argv[2]
if (deployment) {
  const retired = await fetch(new URL('/favicon.png', deployment), { redirect: 'manual' })
  assert.equal(retired.status, 410, 'The deployed /favicon.png must return 410 Gone.')

  const current = await fetch(new URL('/svg/favicon.svg', deployment), { redirect: 'manual' })
  assert.equal(current.status, 200)
  assert.match(current.headers.get('content-type') ?? '', /^image\/svg\+xml\b/)
}
