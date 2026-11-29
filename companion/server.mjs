import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { MODEL_BOOKMARK_REQUEST_BYTES } from '../src/domain/model-bookmark.ts'
import { companionPaths, modelProviderHeader } from '../src/types/companion.ts'
import { InputError, readJson } from './contract.mjs'
import { openLocalSite, sendJson } from './local-site.mjs'
import { createModel } from './model.mjs'

const dist = fileURLToPath(new URL('../dist/', import.meta.url))

export async function startCompanion({ root = dist, port = 1890, model = createModel(null) } = {}) {
  let busy = false

  async function handleApi(req, res, path, origin) {
    if ((req.headers.origin !== undefined && req.headers.origin !== origin)
      || ['cross-site', 'same-site'].includes(req.headers['sec-fetch-site']))
      throw new InputError('This endpoint is available only on the companion origin.', 403)
    if (req.method === 'GET' && path === companionPaths.status)
      return sendJson(res, 200, { provider: model.provider })
    if (req.method !== 'POST' || path !== companionPaths.organize)
      throw new InputError('Unknown endpoint.', 404)
    if (req.headers.origin !== origin)
      throw new InputError('Same-origin requests only.', 403)
    if (req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json')
      throw new InputError('Expected application/json.', 415)
    const confirmedProvider = req.headers[modelProviderHeader]
    if ((model.provider || confirmedProvider) && confirmedProvider !== model.provider)
      throw new InputError('The model changed. Review the recipient before trying again.', 409)
    if (Number(req.headers['content-length']) > MODEL_BOOKMARK_REQUEST_BYTES)
      throw new InputError('Request exceeds the size limit.', 413)
    const body = await readJson(req, MODEL_BOOKMARK_REQUEST_BYTES)
    if (busy)
      throw new InputError('A model request is already running.', 429)
    busy = true
    try {
      sendJson(res, 200, await model.organizeBookmarks(body))
    }
    finally {
      busy = false
    }
  }

  const server = createServer(await openLocalSite(root, handleApi))
  server.requestTimeout = 30_000
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(port, '127.0.0.1', resolve)
  })
  return server
}

if (import.meta.main) {
  try {
    const { values } = parseArgs({ options: { provider: { type: 'string' } } })
    await startCompanion({ model: createModel(values.provider ?? null) })
    console.info('C2Tab is running at http://127.0.0.1:1890')
  }
  catch (error) {
    console.error(error.code === 'EADDRINUSE' ? 'Port 1890 is in use. Stop the existing preview first.' : error.message)
    process.exitCode = 1
  }
}
