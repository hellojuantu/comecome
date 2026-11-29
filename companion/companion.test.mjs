import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import { spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import { request } from 'node:http'
import { createConnection } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { MODEL_BOOKMARK_REQUEST_BYTES } from '../src/domain/model-bookmark.ts'
import { startTestCompanion, startTestServer } from '../tests/support/http-server.mjs'
import { createModel } from './model.mjs'

async function fixture(t, model) {
  const dir = await mkdtemp(join(tmpdir(), 'c2tab-test-'))
  const root = join(dir, 'site')
  await mkdir(root)
  await writeFile(join(root, 'index.html'), '<title>C2Tab</title>')
  const server = await startTestCompanion({ root, model })
  t.after(async () => {
    await server.close()
    await rm(dir, { recursive: true })
  })
  const { origin } = server
  const route = (path, init) => fetch(origin + path, init)
  const api = (path, method, payload, headers = {}) => route(`/api/c2tab/${path}`, {
    method,
    headers: { 'content-type': 'application/json', origin, ...headers },
    body: JSON.stringify(payload),
  })
  return { route, api, dir, root, origin }
}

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

test('the model service serves the app and checks request origin, host and content', async (t) => {
  const { route, api, dir, root, origin } = await fixture(t)
  assert.equal(await (await route('/setting', { headers: { accept: 'text/html' } })).text(), '<title>C2Tab</title>')
  assert.deepEqual(await (await route('/api/c2tab/status')).json(), { provider: null })
  assert.equal((await api('model/organize', 'POST', { bookmarks: [] })).status, 503)
  assert.equal((await api('model/workspace', 'POST', { prompt: 'test' })).status, 404)
  assert.equal((await api('model/organize', 'POST', {}, { origin: 'http://foreign.invalid' })).status, 403)
  assert.equal((await route('/api/c2tab/status', { headers: { origin: 'null' } })).status, 403)
  assert.equal((await route('/api/c2tab/status', { headers: { 'sec-fetch-site': 'cross-site' } })).status, 403)
  assert.equal((await api('model/organize', 'POST', {}, { 'content-type': 'text/plain' })).status, 415)
  const broken = await route('/api/c2tab/model/organize', {
    method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: '{broken',
  })
  assert.equal(broken.status, 400)
  const badHost = await new Promise((resolve, reject) => {
    const req = request(new URL('/api/c2tab/status', origin), { headers: { host: 'foreign.invalid' } }, resolve)
    req.on('error', reject).end()
  })
  badHost.resume()
  assert.equal(badHost.statusCode, 403)
  await writeFile(join(dir, 'private.txt'), 'private')
  await symlink(join(dir, 'private.txt'), join(root, 'outside.txt'))
  assert.equal((await route('/outside.txt')).status, 404)
})

test('the model service CLI resolves a symbolic link and checks the provider', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'c2tab-cli-'))
  t.after(() => rm(dir, { recursive: true }))
  const command = join(dir, 'server.mjs')
  await symlink(fileURLToPath(new URL('./server.mjs', import.meta.url)), command)
  const server = spawnSync(process.execPath, [command, '--provider', 'unknown'], { encoding: 'utf8', timeout: 5000 })
  assert.equal(server.status, 1)
  assert.match(server.stderr, /Use --provider ollama or --provider openai/)
})

test('model POST accepts the UTF-8 request limit and rejects one more byte before calling the model', async (t) => {
  const payload = { bookmarks: [{ id: 1, title: '文献', url: 'https://example.org/research' }] }
  const calls = []
  const { origin, route } = await fixture(t, {
    provider: 'ollama',
    organizeBookmarks(body) {
      calls.push(body)
      return { groups: [{ name: 'Reading', bookmarkIds: [1] }], titles: {}, tags: {} }
    },
  })
  const post = body => route('/api/c2tab/model/organize', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin, 'x-c2tab-model-provider': 'ollama' },
    body,
  })
  const json = JSON.stringify(payload)
  const atLimit = json + ' '.repeat(MODEL_BOOKMARK_REQUEST_BYTES - Buffer.byteLength(json))
  assert.equal((await post(atLimit)).status, 200)
  const rejected = await post(`${atLimit} `)
  assert.equal(rejected.status, 413)
  assert.deepEqual(await rejected.json(), { error: 'Request exceeds the size limit.' })
  assert.deepEqual(calls, [payload])
})

test('OpenAI sends only the requested selection and returns validated edits', async (t) => {
  const rawUrl = 'https://example.org/notes/$&?view=personal#draft'
  const input = { bookmarks: [{ id: 10, title: `Notes · ${rawUrl}`, url: rawUrl }] }
  let sentBookmarks
  const draft = { groups: [{ name: 'Tools', bookmarkIds: [10] }], edits: [{ id: 10, title: 'Short', tags: ['tool'] }] }
  let calls = 0
  const model = createModel('openai', { OPENAI_MODEL: 'test-model', OPENAI_API_KEY: 'test-secret' }, async (url, options) => {
    calls++
    assert.equal(url, 'https://api.openai.com/v1/responses')
    assert.equal(options.redirect, 'error')
    assert.equal(options.headers.Authorization, 'Bearer test-secret')
    const payload = JSON.parse(options.body)
    sentBookmarks = JSON.parse(payload.input).bookmarks
    assert.equal(payload.model, 'test-model')
    assert.equal(payload.store, false)
    return Response.json({ status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(draft) }] }] })
  })
  const { api } = await fixture(t, model)
  const organize = (payload, provider = 'openai') => api('model/organize', 'POST', payload, { 'X-C2Tab-Model-Provider': provider })
  assert.deepEqual(await (await api('status', 'GET')).json(), { provider: 'openai' })
  assert.equal((await api('model/organize', 'POST', input)).status, 409)
  assert.equal((await organize(input, 'ollama')).status, 409)
  assert.equal((await organize({ ...input, key: 'unexpected' })).status, 400)
  const oversized = Array.from({ length: 51 }, (_, id) => ({ ...input.bookmarks[0], id }))
  assert.equal((await organize({ bookmarks: oversized })).status, 400)
  assert.equal((await organize({ bookmarks: [{ id: 10, title: 'Private', url: 'https://user:pass@example.org/path' }] })).status, 400)
  const boundary = { id: 10, title: 't'.repeat(512), url: 'https://example.org/'.padEnd(8192, 'a') }
  for (const field of ['title', 'url']) {
    const tooLong = { ...boundary, [field]: `${boundary[field]}a` }
    assert.equal((await organize({ bookmarks: [tooLong] })).status, 400)
  }
  assert.equal(calls, 0)
  assert.equal((await organize({ bookmarks: [boundary] })).status, 200)
  assert.deepEqual(sentBookmarks, [boundary])
  assert.deepEqual(await (await organize(input)).json(), {
    groups: draft.groups, titles: { 10: 'Short' }, tags: { 10: ['tool'] },
  })
  assert.deepEqual(sentBookmarks, [{ id: 10, title: 'Notes · https://example.org/notes/$&', url: 'https://example.org/notes/$&' }])
  draft.groups[0].confidence = 1
  assert.equal((await organize(input)).status, 502)
  draft.groups = [{ name: 'Reading', bookmarkIds: [99] }]
  assert.equal((await organize(input)).status, 502)
  assert.equal(calls, 4)
})

test('Ollama organizes the selected bookmarks with an installed local model', async (t) => {
  const input = { bookmarks: [{ id: 3, title: 'Book', url: 'https://books.example/chapter?edition=1#page' }] }
  const group = { name: 'Reading', bookmarkIds: [3] }
  let remote = false
  let bad = false
  const requests = []
  const model = createModel('ollama', { C2TAB_OLLAMA_MODEL: 'local-test' }, async (url, options) => {
    requests.push(url)
    assert.equal(options.redirect, 'error')
    assert.equal(options.headers.Authorization, undefined)
    const body = JSON.parse(options.body)
    if (url === 'http://127.0.0.1:11434/api/show') {
      assert.deepEqual(body, { model: 'local-test' })
      return Response.json(remote ? { remote_host: 'https://ollama.com' } : { model_info: { 'general.architecture': 'llama' } })
    }
    assert.equal(url, 'http://127.0.0.1:11434/api/chat')
    assert.deepEqual(JSON.parse(body.messages[1].content), { bookmarks: [{ id: 3, title: 'Book', url: 'https://books.example/chapter' }] })
    const groups = bad ? [{ ...group, bookmarkIds: [99] }] : [group]
    return Response.json({ message: { content: JSON.stringify({ groups, edits: [] }) } })
  })
  const { api } = await fixture(t, model)
  const act = () => api('model/organize', 'POST', input, { 'X-C2Tab-Model-Provider': 'ollama' })
  assert.deepEqual(await (await act()).json(), { groups: [group], titles: {}, tags: {} })
  remote = true
  assert.equal((await act()).status, 502)
  assert.equal(requests.length, 3)
  remote = false
  bad = true
  assert.equal((await act()).status, 502)
})
