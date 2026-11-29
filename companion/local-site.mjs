import { createReadStream } from 'node:fs'
import { realpath, stat } from 'node:fs/promises'
import { extname, resolve, sep } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { InputError } from './contract.mjs'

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

export function sendJson(res, status, value) {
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

export async function openLocalSite(root, handleApi) {
  const directory = await realpath(root)
  await stat(resolve(directory, 'index.html'))

  async function handle(req, res) {
    try {
      res.setHeader('X-Content-Type-Options', 'nosniff')
      res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
      res.setHeader('X-Frame-Options', 'DENY')
      const host = `127.0.0.1:${req.socket.localPort}`
      const origin = `http://${host}`
      if (req.headers.host !== host)
        throw new InputError('Invalid host.', 403)
      if (!req.url.startsWith('/') || req.url.startsWith('//'))
        throw new InputError('Invalid request.')
      const path = new URL(req.url, origin).pathname
      if (!path.startsWith('/api/'))
        return await asset(req, res, path, directory)
      if (!handleApi)
        throw new InputError('Unknown endpoint.', 404)
      await handleApi(req, res, path, origin)
    }
    catch (error) {
      if (!res.headersSent && !res.destroyed)
        sendJson(res, error instanceof InputError ? error.status : 500, { error: error instanceof InputError ? error.message : 'Companion request failed.' })
    }
  }
  return { directory, handle }
}
