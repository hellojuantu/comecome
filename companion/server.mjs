import { realpath } from 'node:fs/promises'
import { createServer } from 'node:http'
import { basename, dirname, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { MODEL_BOOKMARK_REQUEST_BYTES } from '../src/domain/model-bookmark.ts'
import { companionPaths, modelProviderHeader } from '../src/types/companion.ts'
import { openCatalog } from './catalog.mjs'
import { InputError, catalogLimit, fields, readJson } from './contract.mjs'
import { openLocalSite, sendJson } from './local-site.mjs'
import { createModel } from './model.mjs'

const dist = fileURLToPath(new URL('../dist/', import.meta.url))

export async function startCompanion({ file, root = dist, port = 1890, model = createModel(null) }) {
  if (!file || !file.trim())
    throw new Error('Pass --file with a path to the local shared catalog database.')
  const { directory, handle } = await openLocalSite(root, handleApi)
  const filePath = resolve(await realpath(dirname(resolve(file))), basename(file))
  const realFile = await realpath(filePath).catch((error) => {
    if (error.code !== 'ENOENT')
      throw error
    return filePath
  })
  if ([filePath, realFile].some(path => path === directory || path.startsWith(directory + sep)))
    throw new Error('Choose a catalog file outside the published site directory.')
  const store = openCatalog(realFile)
  let busy = false

  async function handleApi(req, res, path, origin) {
    if ((req.headers.origin !== undefined && req.headers.origin !== origin)
      || ['cross-site', 'same-site'].includes(req.headers['sec-fetch-site']))
      throw new InputError('This endpoint is available only on the companion origin.', 403)
    if (req.method === 'GET' && path === companionPaths.status)
      return sendJson(res, 200, { provider: model.provider })
    if (req.method === 'GET' && path === companionPaths.catalog)
      return sendJson(res, 200, store.read())

    const catalogWrite = req.method === 'PUT' && path === companionPaths.catalog
    const modelAction = req.method === 'POST' && path === companionPaths.organize
    if (!catalogWrite && !modelAction)
      throw new InputError('Unknown endpoint.', 404)
    if (req.headers.origin !== origin)
      throw new InputError('Same-origin requests only.', 403)
    if (req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json')
      throw new InputError('Expected application/json.', 415)
    const confirmedProvider = req.headers[modelProviderHeader]
    if (modelAction && (model.provider || confirmedProvider) && confirmedProvider !== model.provider)
      throw new InputError('The model changed. Review the recipient before trying again.', 409)
    const limit = catalogWrite ? catalogLimit + 64 : MODEL_BOOKMARK_REQUEST_BYTES
    if (Number(req.headers['content-length']) > limit)
      throw new InputError('Request exceeds the size limit.', 413)
    const body = await readJson(req, limit)
    if (catalogWrite) {
      fields(body, ['catalog'])
      const previous = req.headers['if-match']
      if (!previous)
        throw new InputError('A catalog revision is required.', 428)
      const revision = (previous.startsWith('"') && previous.endsWith('"')) ? previous.slice(1, -1) : previous
      return sendJson(res, 200, store.replace(body.catalog, revision))
    }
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

  const server = createServer(handle)
  server.on('close', () => store.close())
  server.requestTimeout = 30_000
  try {
    await new Promise((resolve, reject) => {
      server.once('error', reject)
      server.listen(port, '127.0.0.1', resolve)
    })
    return server
  }
  catch (error) {
    store.close()
    throw error
  }
}

if (import.meta.main) {
  try {
    const { values } = parseArgs({ options: { file: { type: 'string' }, provider: { type: 'string' } } })
    await startCompanion({ file: values.file, model: createModel(values.provider ?? null) })
    console.info('C2Tab is running at http://127.0.0.1:1890')
  }
  catch (error) {
    console.error(error.code === 'EADDRINUSE' ? 'Port 1890 is in use. Stop the existing preview first.' : error.message)
    process.exitCode = 1
  }
}
