import { Buffer } from 'node:buffer'
import { once } from 'node:events'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { bookmarkTools } from './bookmark-tools.mjs'
import { openCatalog } from './catalog.mjs'
import { InputError, fields } from './contract.mjs'

const version = '2025-11-25'
function fault(id, code, message) {
  return { jsonrpc: '2.0', id, error: { code, message } }
}

function session(actions) {
  let phase = 'new'
  return (request) => {
    const id = request?.id
    if (request?.jsonrpc !== '2.0' || typeof request.method !== 'string'
      || (id !== undefined && typeof id !== 'string' && !Number.isSafeInteger(id)))
      return fault(null, -32600, 'Invalid request.')
    const { method, params } = request
    if (id === undefined) {
      if (phase === 'starting' && method === 'notifications/initialized')
        phase = 'ready'
      return
    }
    let result
    if (method === 'ping') {
      result = {}
    }
    else if (method === 'initialize' && phase === 'new') {
      if (typeof params?.protocolVersion !== 'string' || typeof params?.clientInfo?.name !== 'string'
        || typeof params?.clientInfo?.version !== 'string' || !params?.capabilities || typeof params.capabilities !== 'object')
        return fault(id, -32602, 'Invalid initialize parameters.')
      phase = 'starting'
      result = { protocolVersion: version, capabilities: { tools: {} }, serverInfo: { name: 'c2tab', version: '1' } }
    }
    else if (phase !== 'ready') {
      return fault(id, -32002, 'Initialize the session first.')
    }
    else if (method === 'tools/list') {
      result = { tools: actions.tools }
    }
    else if (method === 'tools/call') {
      try {
        fields(params, ['name'], ['arguments', '_meta'])
        if (!actions.tools.some(tool => tool.name === params.name))
          return fault(id, -32602, 'Unknown tool.')
        const answer = actions.call(params.name, params.arguments ?? {})
        result = { content: [{ type: 'text', text: JSON.stringify(answer) }] }
      }
      catch (error) {
        result = { isError: true, content: [{ type: 'text', text: error instanceof InputError ? error.message : 'Catalog operation failed.' }] }
      }
    }
    else {
      return fault(id, -32601, 'Method not found.')
    }
    return { jsonrpc: '2.0', id, result }
  }
}

async function serve(file, write) {
  if (!file?.trim())
    throw new Error('Pass --file with the path to a catalog created by the companion.')
  const store = openCatalog(file, { readOnly: !write })
  const dispatch = session(bookmarkTools(store, write))
  let pending = Buffer.alloc(0)
  const limit = 1024 * 1024
  try {
    for await (const chunk of process.stdin) {
      pending = Buffer.concat([pending, chunk])
      let end = pending.indexOf(10)
      while (end >= 0) {
        if (end > limit)
          throw new Error('MCP message exceeds the size limit.')
        let response
        try {
          response = dispatch(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(pending.subarray(0, end))))
        }
        catch {
          response = fault(null, -32700, 'Invalid JSON.')
        }
        pending = pending.subarray(end + 1)
        end = pending.indexOf(10)
        if (response && !process.stdout.write(`${JSON.stringify(response)}\n`))
          await once(process.stdout, 'drain')
      }
      if (pending.length > limit)
        throw new Error('MCP message exceeds the size limit.')
    }
  }
  finally {
    store.close()
  }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    const { values } = parseArgs({ options: { file: { type: 'string' }, write: { type: 'boolean' } } })
    await serve(values.file, values.write === true)
  }
  catch {
    console.error('Unable to serve MCP. Check --file and start the companion to initialize its database.')
    process.exitCode = 1
  }
}
