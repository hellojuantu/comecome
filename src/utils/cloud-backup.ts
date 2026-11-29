// The file prefix fixes the cipher, KDF, salt length and IV length for this format.
const tag = new TextEncoder().encode('C2Tab-v1\n')
const saltLength = 16
const ivLength = 12
// Browser HTTP stacks can change non-ASCII bytes before forwarding the tag.
const asciiStrongEntityTag = /^"[\x21\x23-\x7E]*"$/

export type CloudErrorCode = 'address' | 'crypto' | 'network' | 'auth' | 'missing' | 'conflict' | 'etag' | 'decrypt'
export class CloudBackupError extends Error {
  constructor(readonly code: CloudErrorCode) {
    super(code)
  }
}

export interface CloudConnection {
  url: string
  username: string
  password: string
  passphrase: string
}

function endpoint(value: string) {
  let url: URL
  try {
    url = new URL(value)
  }
  catch {
    throw new CloudBackupError('address')
  }
  const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  if ((url.protocol !== 'https:' && !(loopback && url.protocol === 'http:'))
    || url.username || url.password || url.hash || url.pathname.endsWith('/'))
    throw new CloudBackupError('address')
  return url
}

async function request(connection: CloudConnection, options: RequestInit = {}) {
  const url = endpoint(connection.url)
  const headers = new Headers(options.headers)
  if (connection.username || connection.password) {
    const bytes = new TextEncoder().encode(`${connection.username}:${connection.password}`)
    const basic = btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join(''))
    headers.set('Authorization', `Basic ${basic}`)
  }
  const abort = new AbortController()
  const timer = setTimeout(() => abort.abort(), 20_000)
  try {
    const response = await fetch(url, {
      ...options,
      headers,
      credentials: 'omit',
      cache: 'no-store',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
      signal: abort.signal,
    })
    if (response.status === 401 || response.status === 403)
      throw new CloudBackupError('auth')
    if (response.status === 412)
      throw new CloudBackupError('conflict')
    if (response.status === 404)
      return undefined
    if (!response.ok)
      throw new CloudBackupError('network')
    return { body: await response.arrayBuffer(), etag: response.headers.get('ETag') }
  }
  catch (error) {
    if (error instanceof CloudBackupError)
      throw error
    throw new CloudBackupError('network')
  }
  finally {
    clearTimeout(timer)
  }
}

async function keyFor(passphrase: string, salt: Uint8Array<ArrayBuffer>) {
  if (!globalThis.crypto?.subtle)
    throw new CloudBackupError('crypto')
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(passphrase), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 600_000 }, material,
    { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'],
  )
}

async function seal(json: string, passphrase: string): Promise<Blob> {
  const salt = crypto.getRandomValues(new Uint8Array(saltLength))
  const iv = crypto.getRandomValues(new Uint8Array(ivLength))
  const key = await keyFor(passphrase, salt)
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(json))
  return new Blob([tag, salt, iv, ciphertext], { type: 'application/octet-stream' })
}

async function openFile(body: ArrayBuffer, passphrase: string) {
  const bytes = new Uint8Array(body)
  if (bytes.length < tag.length + saltLength + ivLength + 16 || !tag.every((byte, i) => bytes[i] === byte))
    throw new CloudBackupError('decrypt')
  const ivStart = tag.length + saltLength
  const dataStart = ivStart + ivLength
  const key = await keyFor(passphrase, bytes.subarray(tag.length, ivStart))
  try {
    const clear = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: bytes.subarray(ivStart, dataStart) }, key, bytes.subarray(dataStart),
    )
    return new TextDecoder().decode(clear)
  }
  catch {
    throw new CloudBackupError('decrypt')
  }
}

export async function loadCloudBackup(connection: CloudConnection) {
  const existing = await request(connection)
  if (!existing)
    throw new CloudBackupError('missing')
  return openFile(existing.body, connection.passphrase)
}

export async function saveCloudBackup(connection: CloudConnection, json: string, confirmReplace: () => boolean) {
  const existing = await request(connection)
  const headers = new Headers()
  if (existing) {
    await openFile(existing.body, connection.passphrase)
    if (existing.etag === null || !asciiStrongEntityTag.test(existing.etag))
      throw new CloudBackupError('etag')
    if (!confirmReplace())
      return false
    headers.set('If-Match', existing.etag)
  }
  else {
    headers.set('If-None-Match', '*')
  }
  const body = await seal(json, connection.passphrase)
  if (!await request(connection, { method: 'PUT', headers, body }))
    throw new CloudBackupError('missing')
  return true
}
