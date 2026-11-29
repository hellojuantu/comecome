import { once } from 'node:events'
import { createServer } from 'node:http'
import { startCompanion } from '../../companion/server.mjs'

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
  return testServer(await startCompanion({ ...options, port: 0 }))
}
