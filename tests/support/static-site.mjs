import { createReadStream } from 'node:fs'
import { realpath, stat } from 'node:fs/promises'
import { extname, resolve, sep } from 'node:path'
import { pipeline } from 'node:stream/promises'

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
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

function status(res, code) {
  res.writeHead(code).end()
}

export async function openStaticSite(root) {
  const directory = await realpath(root)
  const index = await realpath(resolve(directory, 'index.html'))
  if (!index.startsWith(directory + sep) || !(await stat(index)).isFile())
    throw new Error('Expected an index.html file in the static site.')

  return async (req, res) => {
    try {
      res.setHeader('X-Content-Type-Options', 'nosniff')
      res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
      res.setHeader('X-Frame-Options', 'DENY')
      const host = `127.0.0.1:${req.socket.localPort}`
      if (req.headers.host !== host)
        return status(res, 403)
      if (!req.url.startsWith('/') || req.url.startsWith('//'))
        return status(res, 400)
      const path = new URL(req.url, `http://${host}`).pathname
      if (path.startsWith('/api/'))
        return status(res, 404)
      if (!['GET', 'HEAD'].includes(req.method))
        return status(res, 405)

      const relative = decodeURIComponent(path).slice(1)
      if (relative.split('/').some(part => part.startsWith('.')) || relative.includes('\\') || relative.includes('\0'))
        return status(res, 404)

      let file
      try {
        file = await realpath(resolve(directory, relative || 'index.html'))
        if (!file.startsWith(directory + sep) || !(await stat(file)).isFile())
          return status(res, 404)
      }
      catch (error) {
        if (error.code !== 'ENOENT' || extname(relative) || !req.headers.accept?.includes('text/html'))
          return status(res, 404)
        file = index
      }

      res.setHeader('Content-Type', mime[extname(file)] || 'application/octet-stream')
      if (req.method === 'HEAD')
        res.end()
      else
        await pipeline(createReadStream(file), res)
    }
    catch {
      if (!res.headersSent && !res.destroyed)
        status(res, 500)
    }
  }
}
