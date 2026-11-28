import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { faviconCandidates, siteHost } from '../src/utils/favicon.ts'

assert.equal(siteHost('https://www.jd.com/path'), 'jd.com')
assert.equal(siteHost('jd.com'), 'jd.com')
assert.equal(siteHost(''), null)

const jd = faviconCandidates('https://www.jd.com/', '')
assert.equal(jd[0], '/site/jd.com.svg')
assert.equal(jd[1], 'https://0x3.com/icon?host=jd.com')
assert.ok(jd[2].startsWith('https://t3.gstatic.com/faviconV2?'))
assert.ok(jd.every(url => !url.includes('iowen')))

const github = faviconCandidates('https://github.com/')
assert.equal(github[0], 'https://0x3.com/icon?host=github.com')

const custom = faviconCandidates('https://github.com/', 'https://example.com/a.png')
assert.equal(custom[0], 'https://example.com/a.png')
assert.equal(custom[1], github[0])

const preset = JSON.parse(readFileSync(new URL('../src/preset.json', import.meta.url)))
const hosts = []
for (const category of preset.data) {
  for (const group of category.groupList) {
    for (const site of group.siteList) {
      const host = siteHost(site.url)
      assert.ok(host, site.url)
      const candidates = faviconCandidates(site.url, site.favicon)
      assert.ok(candidates.length >= 2, site.url)
      assert.ok(candidates.every(url => !url.includes('iowen')), site.url)
      hosts.push(host)
    }
  }
}

const unique = [...new Set(hosts)]
let ok = 0
const failed = []

async function imageOk(url) {
  if (url.startsWith('/'))
    return true
  const response = await fetch(url, { signal: AbortSignal.timeout(8000) })
  const type = response.headers.get('content-type') || ''
  const bytes = new Uint8Array(await response.arrayBuffer())
  return response.ok && type.startsWith('image/') && bytes.length > 32
}

async function check(host) {
  const candidates = faviconCandidates(`https://${host}/`)
  const errors = []
  for (const url of candidates) {
    try {
      if (await imageOk(url))
        return null
      errors.push(`${url} not-image`)
    }
    catch (error) {
      errors.push(`${url} ${error.name}`)
    }
  }
  return `${host} ${errors.join(' | ')}`
}

const queue = unique.slice()
const workers = Array.from({ length: 6 }, async () => {
  while (queue.length) {
    const host = queue.shift()
    const failure = await check(host)
    if (failure)
      failed.push(failure)
    else
      ok += 1
  }
})
await Promise.all(workers)

console.log(`preset hosts ${unique.length}, icons ${ok}, failed ${failed.length}`)
for (const line of failed)
  console.log(line)

assert.equal(failed.length, 0)
