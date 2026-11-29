import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { startBuiltTestSite } from './http-server.mjs'

test('UI previews serve the built app without SQLite or a companion API', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'c2tab-static-test-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const site = await startBuiltTestSite(directory)
  try {
    const page = await fetch(`${site.origin}/setting`, { headers: { accept: 'text/html' } })
    assert.equal(page.status, 200)
    assert.match(await page.text(), /<div id="app">/)

    const logo = await fetch(`${site.origin}/svg/logo.svg`, { method: 'HEAD' })
    assert.equal(logo.headers.get('content-type'), 'image/svg+xml')
    assert.equal(await logo.text(), '')

    const catalog = await fetch(`${site.origin}/api/c2tab/catalog`)
    assert.equal(catalog.status, 404)
  }
  finally {
    await site.close()
  }
})
