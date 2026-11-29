import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import { createConnection } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { startBuiltTestSite, startTestServer } from './http-server.mjs'

test('UI previews serve the built app and leave unknown requests unmatched', async (t) => {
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

    const missing = await fetch(`${site.origin}/api/unknown`, { headers: { accept: 'text/html' } })
    assert.equal(missing.status, 404)

    const outside = join(directory, 'outside.txt')
    await writeFile(outside, 'outside the static build')
    await symlink(outside, join(directory, 'dist', 'outside.txt'))
    assert.equal((await fetch(`${site.origin}/outside.txt`)).status, 404)
  }
  finally {
    await site.close()
  }
})

test('HTTP test servers close connections that have sent no request', { timeout: 5000 }, async (t) => {
  const server = await startTestServer((req, res) => res.end('ready'))
  const { hostname, port } = new URL(server.origin)
  const socket = createConnection({ host: hostname, port })
  t.after(() => socket.destroy())
  const closed = once(socket, 'close')
  try {
    await once(socket, 'connect')
    assert.equal(await (await fetch(server.origin)).text(), 'ready')
  }
  finally {
    await server.close()
  }
  await closed
})
