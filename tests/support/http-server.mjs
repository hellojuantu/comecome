import { execFile } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { openLocalSite } from '../../companion/local-site.mjs'

function testServer(server) {
  return {
    origin: `http://127.0.0.1:${server.address().port}`,
    close() {
      return new Promise((resolve, reject) => {
        server.close(error => error ? reject(error) : resolve())
        server.closeAllConnections()
      })
    },
  }
}

export async function startTestServer(handle) {
  const server = createServer(handle)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  return testServer(server)
}

export async function startTestCompanion(options) {
  const { startCompanion } = await import('../../companion/server.mjs')
  return testServer(await startCompanion({ ...options, port: 0 }))
}

export async function startStaticSite(root) {
  const { handle } = await openLocalSite(root)
  return startTestServer(handle)
}

export async function startBuiltTestSite(directory, { offlineDrive = false, clientId = '' } = {}) {
  const root = join(directory, 'dist')
  const vite = fileURLToPath(new URL('../../node_modules/vite/bin/vite.js', import.meta.url))
  await promisify(execFile)(process.execPath, [vite, 'build', '--outDir', root, '--logLevel', 'error'], {
    env: { ...process.env, VITE_GOOGLE_DRIVE_CLIENT_ID: clientId, VITE_GOOGLE_DRIVE_OFFLINE: String(offlineDrive) },
  })
  return startStaticSite(root)
}
