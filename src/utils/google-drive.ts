const clientId = import.meta.env.VITE_GOOGLE_DRIVE_CLIENT_ID?.trim()
export const offlineDrive = import.meta.env.VITE_GOOGLE_DRIVE_OFFLINE === 'true'
export const driveConfigured = offlineDrive || Boolean(clientId)
const scope = 'https://www.googleapis.com/auth/drive.appdata'
const files = 'https://www.googleapis.com/drive/v2/files'
const uploads = 'https://www.googleapis.com/upload/drive/v2/files'
const filename = 'c2tab-backup.json'
const metadataFields = 'fields=id,etag,modifiedDate'

export class DriveError extends Error {
  constructor(readonly code: 'auth' | 'network' | 'conflict' | 'invalid' | 'config') {
    super(code)
  }
}

interface GoogleIdentity {
  accounts: { oauth2: { initTokenClient: (options: {
    client_id: string
    scope: string
    include_granted_scopes: boolean
    callback: (result: { access_token?: string; expires_in?: string; error?: string }) => void
    error_callback: () => void
  }) => { requestAccessToken: () => void } } }
}

function identity() {
  return (window as Window & { google?: GoogleIdentity }).google?.accounts.oauth2
}

let loading: Promise<void> | undefined
async function preloadDriveAuthorization() {
  if (!clientId)
    throw new DriveError('config')
  if (identity())
    return
  if (!loading) {
    loading = new Promise<void>((resolve, reject) => {
      const script = document.createElement('script')
      script.src = 'https://accounts.google.com/gsi/client'
      script.async = true
      function failed() {
        script.remove()
        reject(new DriveError('network'))
      }
      script.onload = () => identity() ? resolve() : failed()
      script.onerror = failed
      document.head.appendChild(script)
    }).catch((error) => {
      loading = undefined
      throw error
    })
  }
  await loading
}

export interface DriveToken {
  value: string
  expiresAt: number
}

function driveToken(value: unknown, seconds: unknown): DriveToken | undefined {
  if (typeof value === 'string' && value && typeof seconds === 'number' && Number.isFinite(seconds) && seconds > 0)
    return { value, expiresAt: Date.now() + seconds * 1000 }
}

export async function refreshDriveToken(): Promise<DriveToken> {
  const response = await sessionRequest('token')
  const data = await response.json()
  const token = driveToken(data.access_token, data.expires_in)
  if (!token)
    throw new DriveError('invalid')
  return token
}

async function sessionRequest(action: 'token' | 'disconnect') {
  let response: Response
  try {
    response = await fetch(`/api/drive/${action}`, {
      method: 'POST', credentials: 'same-origin', cache: 'no-store', signal: AbortSignal.timeout(30000),
    })
  }
  catch {
    throw new DriveError('network')
  }
  if (response.status === 401)
    throw new DriveError('auth')
  if (!response.ok)
    throw new DriveError('network')
  return response
}

const authorizationIntent = 'c2tab-drive-authorization'
const homeAuthorizationPrefix = 'home:'

export type DriveIntent = 'connect' | 'rebind' | `resume:${string}`

function isDriveIntent(value: string | null): value is DriveIntent {
  return value === 'connect' || value === 'rebind' || value?.startsWith('resume:') === true
}

export function beginDriveAuthorization(intent: DriveIntent, fromHome: boolean) {
  sessionStorage.setItem(authorizationIntent, fromHome ? `${homeAuthorizationPrefix}${intent}` : intent)
  window.location.assign('/api/drive/connect')
}

// A redirect authorizes only its originating tab's next visit, including a cancelled visit.
export function takeDriveAuthorization() {
  const stored = sessionStorage.getItem(authorizationIntent)
  sessionStorage.removeItem(authorizationIntent)
  if (new URLSearchParams(window.location.search).get('drive') !== 'connected')
    return null
  const homeIntent = stored?.startsWith(homeAuthorizationPrefix) ? stored.slice(homeAuthorizationPrefix.length) : null
  const intent = homeIntent ?? stored
  return isDriveIntent(intent) ? { intent, fromHome: homeIntent !== null } : null
}

export async function endDriveSession() {
  await sessionRequest('disconnect')
}

export async function authorizeDrive(): Promise<DriveToken> {
  await preloadDriveAuthorization()
  const oauth = identity()
  if (!oauth || !clientId)
    throw new DriveError('config')
  return new Promise((resolve, reject) => {
    const client = oauth.initTokenClient({
      client_id: clientId,
      scope,
      include_granted_scopes: false,
      callback(result) {
        const token = driveToken(result.access_token, Number(result.expires_in))
        if (!result.error && token)
          resolve(token)
        else
          reject(new DriveError('auth'))
      },
      error_callback: () => reject(new DriveError('auth')),
    })
    client.requestAccessToken()
  })
}

export interface DriveBackup {
  id: string
  etag: string
  json: string
  updatedAt?: number
}

async function request(token: string, url: URL | string, options: RequestInit = {}) {
  const headers = new Headers(options.headers)
  headers.set('Authorization', `Bearer ${token}`)
  let response: Response
  try {
    response = await fetch(url, { ...options, headers, cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(30000) })
  }
  catch {
    throw new DriveError('network')
  }
  if (response.status === 401 || response.status === 403)
    throw new DriveError('auth')
  if (response.status === 412 || response.status === 404)
    throw new DriveError('conflict')
  if (!response.ok)
    throw new DriveError('network')
  return response
}

function metadata(item: { id?: unknown; etag?: unknown; modifiedDate?: unknown }) {
  if (typeof item?.id !== 'string' || !item.id || typeof item.etag !== 'string' || !item.etag)
    throw new DriveError('invalid')
  const time = typeof item.modifiedDate === 'string' ? Date.parse(item.modifiedDate) : NaN
  return { id: item.id, etag: item.etag, updatedAt: Number.isFinite(time) ? time : undefined }
}

// Drive allows multiple files with the same name. All clients choose the same oldest file,
// including when two devices create the empty synchronization file at the same time.
type DriveFile = { kind: 'file-changed' } | { kind: 'empty' } | { kind: 'current'; file: DriveBackup }

export async function readDriveBackup(token: string, known: Pick<DriveBackup, 'id'> | DriveBackup | null): Promise<DriveFile> {
  const url = new URL(files)
  url.search = new URLSearchParams({
    spaces: 'appDataFolder',
    q: `trashed = false and title = '${filename}'`,
    fields: 'items(id,etag,createdDate,modifiedDate),nextPageToken',
    orderBy: 'createdDate',
  }).toString()
  const candidates: { id: string; etag: string; created: string; updatedAt?: number }[] = []
  let page = ''
  do {
    if (page)
      url.searchParams.set('pageToken', page)
    const list = await (await request(token, url)).json()
    if (!Array.isArray(list.items))
      throw new DriveError('invalid')
    for (const item of list.items)
      candidates.push({ ...metadata(item), created: typeof item.createdDate === 'string' ? item.createdDate : '' })
    page = list.nextPageToken
  } while (page)
  candidates.sort((a, b) => {
    if (a.created !== b.created)
      return a.created < b.created ? -1 : 1
    return a.id < b.id ? -1 : Number(a.id > b.id)
  })
  const primary = candidates[0]
  if (known && !candidates.some(item => item.id === known.id))
    return { kind: 'file-changed' }
  if (!primary)
    return { kind: 'empty' }
  const { id, etag } = primary
  if (known?.id === id && 'json' in known && known.etag === etag)
    return { kind: 'current', file: { ...known, updatedAt: primary.updatedAt ?? known.updatedAt } }

  const file = `${files}/${encodeURIComponent(id)}`
  const json = await (await request(token, `${file}?alt=media`)).text()
  const after = metadata(await (await request(token, `${file}?${metadataFields}`)).json())
  if (id !== after.id || etag !== after.etag)
    throw new DriveError('conflict')
  return { kind: 'current', file: { ...after, json } }
}

// Creation publishes only the empty baseline. The caller re-lists before putting user data.
export async function createDriveBackup(token: string, emptyJson: string) {
  const boundary = `c2tab-${crypto.randomUUID()}`
  const info = JSON.stringify({ title: filename, mimeType: 'application/json', parents: [{ id: 'appDataFolder' }] })
  const body = [info, emptyJson].map(part => `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${part}\r\n`).join('')
  await request(token, `${uploads}?uploadType=multipart&${metadataFields}`, {
    method: 'POST',
    headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
    body: `${body}--${boundary}--\r\n`,
  })
}

export async function saveDriveBackup(token: string, json: string, previous: DriveBackup): Promise<DriveBackup> {
  const response = await request(token, `${uploads}/${encodeURIComponent(previous.id)}?uploadType=media&${metadataFields}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', 'If-Match': previous.etag },
    body: json,
  })
  const file = metadata(await response.json())
  if (file.id !== previous.id)
    throw new DriveError('conflict')
  return { ...file, json }
}
