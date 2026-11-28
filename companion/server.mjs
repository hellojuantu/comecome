import { createReadStream } from 'node:fs'
import { realpath, stat } from 'node:fs/promises'
import { createServer } from 'node:http'
import { basename, dirname, extname, resolve, sep } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { MODEL_BOOKMARK_REQUEST_BYTES } from '../src/domain/model-bookmark.ts'
import { companionPaths, modelProviderHeader } from '../src/types/companion.ts'
import { openCatalog } from './catalog.mjs'
import { InputError, catalogLimit, fields, readJson } from './contract.mjs'
import { createModel } from './model.mjs'

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
}
const dist = fileURLToPath(new URL('../dist/', import.meta.url))

function send(res, status, value) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
  res.end(JSON.stringify(value))
}

async function asset(req, res, path, root) {
  if (!['GET', 'HEAD'].includes(req.method))
    throw new InputError('Method not allowed.', 405)
  const relative = decodeURIComponent(path).slice(1)
  if (relative.split('/').some(part => part.startsWith('.')) || relative.includes('\\') || relative.includes('\0'))
    throw new InputError('File not found.', 404)
  let file = resolve(root, relative || 'index.html')
  try {
    file = await realpath(file)
    if (!file.startsWith(root + sep) || !(await stat(file)).isFile())
      throw new InputError('File not found.', 404)
  }
  catch (error) {
    if (error.code !== 'ENOENT' || extname(relative) || !req.headers.accept?.includes('text/html'))
      throw new InputError('File not found.', 404)
    file = await realpath(resolve(root, 'index.html'))
    if (!file.startsWith(root + sep))
      throw new InputError('File not found.', 404)
  }
  res.setHeader('Content-Type', mime[extname(file)] || 'application/octet-stream')
  if (req.method === 'HEAD')
    res.end()
  else
    await pipeline(createReadStream(file), res)
}

export async function startCompanion({ file, root = dist, port = 1890, model = createModel(null) }) {
  if (!file || !file.trim())
    throw new Error('Pass --file with a path to the local shared catalog database.')
  const directory = await realpath(root)
  await stat(resolve(directory, 'index.html'))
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

  const server = createServer(async (req, res) => {
    try {
      res.setHeader('X-Content-Type-Options', 'nosniff')
      res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
      res.setHeader('X-Frame-Options', 'DENY')
      const host = `127.0.0.1:${server.address().port}`
      const origin = `http://${host}`
      if (req.headers.host !== host)
        throw new InputError('Invalid host.', 403)
      if (!req.url.startsWith('/') || req.url.startsWith('//'))
        throw new InputError('Invalid request.')
      const path = new URL(req.url, origin).pathname
      if (!path.startsWith('/api/'))
        return await asset(req, res, path, directory)
      if ((req.headers.origin !== undefined && req.headers.origin !== origin)
        || ['cross-site', 'same-site'].includes(req.headers['sec-fetch-site']))
        throw new InputError('This endpoint is available only on the companion origin.', 403)
      if (req.method === 'GET' && path === companionPaths.status)
        return send(res, 200, { provider: model.provider })
      if (req.method === 'GET' && path === companionPaths.catalog)
        return send(res, 200, store.read())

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
        return send(res, 200, store.replace(body.catalog, revision))
      }
      if (busy)
        throw new InputError('A model request is already running.', 429)
      busy = true
      try {
        send(res, 200, await model.organizeBookmarks(body))
      }
      finally {
        busy = false
      }
    }
    catch (error) {
      if (!res.headersSent && !res.destroyed)
        send(res, error instanceof InputError ? error.status : 500, { error: error instanceof InputError ? error.message : 'Companion request failed.' })
    }
  })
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

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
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
