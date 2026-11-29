import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import { spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, mkdtemp, rm, stat, symlink, writeFile } from 'node:fs/promises'
import { request } from 'node:http'
import { createConnection } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { bookmarkToolSchemas } from '../src/domain/bookmark-tools.ts'
import { MODEL_BOOKMARK_REQUEST_BYTES } from '../src/domain/model-bookmark.ts'
import { startTestCompanion, startTestServer } from '../tests/support/http-server.mjs'
import { catalogLimit } from './contract.mjs'
import { createModel } from './model.mjs'

const sample = [{
  id: 1,
  name: 'Daily',
  groupList: [{
    id: 2,
    name: 'Apps',
    siteList: [
      { id: 3, name: 'First', url: 'https://one.example', tags: ['dev'] },
      { id: 3, name: 'Second', url: 'https://two.example' },
    ],
  }],
}]

async function fixture(t, model) {
  const dir = await mkdtemp(join(tmpdir(), 'c2tab-test-'))
  const root = join(dir, 'site')
  await mkdir(root)
  const file = join(dir, 'private.sqlite')
  await writeFile(join(root, 'index.html'), '<title>C2Tab</title>')
  const server = await startTestCompanion({ root, file, model })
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
  return { route, api, file, root, origin }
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

test('HTTP serves the app and rejects foreign origins, hosts, invalid JSON and public data paths', async (t) => {
  const { route, api, file, root, origin } = await fixture(t)
  assert.equal(await (await route('/settings', { headers: { accept: 'text/html' } })).text(), '<title>C2Tab</title>')
  assert.deepEqual(await (await route('/api/c2tab/status')).json(), { provider: null })
  assert.equal((await api('model/organize', 'POST', { bookmarks: [] })).status, 503)
  assert.equal((await api('model/workspace', 'POST', { prompt: 'test' })).status, 404)
  assert.equal((await api('catalog', 'PUT', { catalog: sample }, { origin: 'http://evil.invalid' })).status, 403)
  assert.equal((await route('/api/c2tab/catalog', { headers: { origin: 'null' } })).status, 403)
  assert.equal((await route('/api/c2tab/catalog', { headers: { 'sec-fetch-site': 'cross-site' } })).status, 403)
  const broken = await route('/api/c2tab/catalog', {
    method: 'PUT', headers: { origin, 'content-type': 'application/json', 'if-match': '0' }, body: '{broken',
  })
  assert.equal(broken.status, 400)
  const badHost = await new Promise((resolve, reject) => {
    const req = request(new URL('/api/c2tab/catalog', origin), { headers: { host: 'evil.invalid' } }, resolve)
    req.on('error', reject).end()
  })
  badHost.resume()
  assert.equal(badHost.statusCode, 403)
  assert.equal((await api('catalog', 'PUT', { catalog: [] })).status, 428)
  assert.equal((await api('catalog', 'PUT', {}, { 'content-type': 'text/plain' })).status, 415)
  assert.equal((await api('catalog', 'PUT', { catalog: sample, unexpected: true }, { 'if-match': '0' })).status, 400)
  await symlink(file, join(root, 'catalog.sqlite'))
  assert.equal((await route('/catalog.sqlite')).status, 404)
  assert.equal((await stat(file)).mode & 0o077, 0)
})

async function stdio(t, file, write = false, entry = fileURLToPath(new URL('./mcp.mjs', import.meta.url))) {
  const child = spawn(process.execPath, [entry, '--file', file, ...(write ? ['--write'] : [])], { stdio: ['pipe', 'pipe', 'pipe'] })
  const closed = once(child, 'exit')
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]()
  let seq = 0
  const send = value => child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', ...value })}\n`)
  async function request(method, params) {
    const id = ++seq
    send({ id, method, params })
    const { value } = await lines.next()
    const response = JSON.parse(value)
    assert.equal(response.id, id)
    return response
  }
  t.after(async () => {
    child.stdin.end()
    assert.equal((await closed)[0], 0)
  })
  const init = await request('initialize', { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'test', version: '1' } })
  assert.equal(init.result.protocolVersion, '2025-11-25')
  assert.equal((await request('tools/list')).error.code, -32002)
  send({ method: 'notifications/initialized' })
  return {
    request,
    call: (name, args) => request('tools/call', { name, arguments: args }),
  }
}

test('companion commands start through a symbolic link', { timeout: 15_000 }, async (t) => {
  const { file, root } = await fixture(t)
  const commands = join(root, '..', 'commands')
  await symlink(fileURLToPath(new URL('./', import.meta.url)), commands, 'dir')

  const server = spawnSync(process.execPath, [join(commands, 'server.mjs')], { encoding: 'utf8', timeout: 5000 })
  assert.equal(server.status, 1)
  assert.match(server.stderr, /Pass --file/)

  const reader = await stdio(t, file, false, join(commands, 'mcp.mjs'))
  const snapshot = await reader.call('list_bookmarks', {})
  assert.equal(snapshot.result.content[0].text, '{"catalog":null,"revision":"0"}')
})

test('the shared catalog round-trips accumulated browser tags', async (t) => {
  const { api } = await fixture(t)
  const catalog = structuredClone(sample)
  const site = catalog[0].groupList[0].siteList[0]
  site.tags = Array.from({ length: 72 }, (_, i) => `saved-tag-${i}`)
  const write = (revision = '0') => api('catalog', 'PUT', { catalog }, { 'If-Match': revision })
  const shared = await write()
  assert.equal(shared.status, 200)
  const snapshot = await shared.json()
  assert.deepEqual(snapshot.catalog, catalog)
  assert.deepEqual(await (await api('catalog', 'GET')).json(), snapshot)

  site.unexpected = true
  assert.equal((await write(snapshot.revision)).status, 400)
  delete site.unexpected
  site.tags = [17]
  assert.equal((await write(snapshot.revision)).status, 400)
  site.tags = []
  site.name += 'x'.repeat(catalogLimit + 1 - JSON.stringify(catalog).length)
  assert.equal((await write(snapshot.revision)).status, 413)
  assert.deepEqual(await (await api('catalog', 'GET')).json(), snapshot)
})

test('browser and separate MCP processes share revisions, ordering and revocation', { timeout: 15_000 }, async (t) => {
  const { api, file } = await fixture(t)
  const initial = await (await api('catalog', 'GET')).json()
  assert.deepEqual(initial, { revision: '0', catalog: null })
  const reader = await stdio(t, file)
  const writer = await stdio(t, file, true)
  const readable = (await reader.request('tools/list')).result.tools
  const writable = (await writer.request('tools/list')).result.tools
  assert.deepEqual(readable.map(tool => tool.name), ['list_bookmarks', 'search_bookmarks'])
  assert.deepEqual(writable.map(tool => tool.name), ['list_bookmarks', 'search_bookmarks', 'add_bookmark', 'organize_bookmarks'])
  assert.deepEqual(readable, writable.slice(0, 2))
  assert.deepEqual(writable.map(tool => tool.inputSchema), [bookmarkToolSchemas.list, bookmarkToolSchemas.search, bookmarkToolSchemas.add, bookmarkToolSchemas.organize])
  for (const tool of writable)
    assert.deepEqual(Object.keys(tool).sort(), ['description', 'inputSchema', 'name'])
  assert.equal((await writer.call('add_bookmark', { title: 'X', url: 'x.com', categoryName: 'Daily', groupName: 'Apps', revision: '0' })).result.isError, true)
  const write = (catalog, revision) => api('catalog', 'PUT', { catalog }, { 'If-Match': revision })
  const shared = await (await write(sample, '"0"')).json()
  assert.deepEqual(shared.catalog, sample)
  const answer = response => JSON.parse(response.result.content[0].text)
  const queryLimit = readable[1].inputSchema.properties.query.maxLength
  assert.deepEqual(answer(await reader.call('search_bookmarks', { query: '😀'.repeat(queryLimit) })).matches, [])
  assert.equal((await reader.call('search_bookmarks', { query: '😀'.repeat(queryLimit + 1) })).result.isError, true)
  const matches = answer(await reader.call('search_bookmarks', { query: 'dev' })).matches
  assert.deepEqual(matches[0].position, { category: 0, group: 0, site: 0 })
  const args = { categoryName: 'Work', groupName: 'Tools', title: 'Demo', url: 'example.org', revision: shared.revision }
  assert.equal((await reader.call('add_bookmark', args)).error.code, -32602)
  const destination = { categoryName: args.categoryName, groupName: args.groupName }
  const positions = [{ category: 0, group: 0, site: 1 }, { category: 0, group: 0, site: 0 }]
  assert.equal((await reader.call('organize_bookmarks', { ...destination, positions, revision: shared.revision })).error.code, -32602)
  assert.deepEqual(await (await api('catalog', 'GET')).json(), shared)
  assert.equal((await writer.call('add_bookmark', { ...args, url: 'javascript:alert(1)' })).result.isError, true)
  const added = answer(await writer.call('add_bookmark', args))
  assert.equal((await write([], shared.revision)).status, 412)
  const move = { ...destination, positions, revision: added.revision }
  const extraPositionField = { ...positions[0], index: 0 }
  assert.equal((await writer.call('organize_bookmarks', { ...move, positions: [extraPositionField] })).result.isError, true)
  const moved = answer(await writer.call('organize_bookmarks', move))
  const current = await (await api('catalog', 'GET')).json()
  assert.deepEqual(current.catalog[1].groupList[0].siteList.map(site => site.name), ['Demo', 'Second', 'First'])
  assert.equal(current.catalog[1].groupList[0].siteList[0].url, 'https://example.org')
  assert.equal((await writer.call('organize_bookmarks', move)).result.isError, true)
  const [browserWrite, agentWrite] = await Promise.all([
    write(current.catalog, moved.revision),
    writer.call('add_bookmark', { ...args, revision: moved.revision }),
  ])
  const wonByAgent = !agentWrite.result.isError
  assert.equal(browserWrite.status, wonByAgent ? 412 : 200)
  const latest = await (await api('catalog', 'GET')).json()
  assert.equal(latest.revision, wonByAgent ? answer(agentWrite).revision : (await browserWrite.json()).revision)
  const revoked = await (await write(null, latest.revision)).json()
  const revokedList = await reader.call('list_bookmarks', {})
  assert.equal(revokedList.result.content[0].text, JSON.stringify({ catalog: revoked.catalog, revision: revoked.revision }))
  assert.deepEqual(answer(await reader.call('search_bookmarks', { query: 'dev' })), { revision: revoked.revision, matches: [] })
  assert.equal((await writer.call('add_bookmark', { ...args, revision: revoked.revision })).result.isError, true)
})

test('stdio accepts Unicode bookmark fields up to their advertised character limits', { timeout: 15000 }, async (t) => {
  const { api, file } = await fixture(t)
  const shared = await api('catalog', 'PUT', { catalog: [] }, { 'If-Match': '0' })
  assert.equal(shared.status, 200)
  const { revision } = await shared.json()
  const writer = await stdio(t, file, true)
  const prefix = 'https://example.org/'
  const input = {
    title: '😀'.repeat(512),
    categoryName: '😀'.repeat(128),
    groupName: '🎵'.repeat(128),
    url: prefix + '🎵'.repeat(8192 - prefix.length),
    revision,
  }
  for (const field of ['title', 'categoryName', 'groupName', 'url']) {
    const response = await writer.call('add_bookmark', { ...input, [field]: `${input[field]}x` })
    assert.equal(response.result.isError, true)
  }
  const accepted = await writer.call('add_bookmark', input)
  assert.equal(accepted.result.isError, undefined, accepted.result.content[0].text)
  const { catalog } = await (await api('catalog', 'GET')).json()
  const [site] = catalog[0].groupList[0].siteList
  assert.equal(site.name, input.title)
  assert.equal(site.url, input.url)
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
