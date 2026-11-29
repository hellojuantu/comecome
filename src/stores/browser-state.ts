import type { DriveBackup } from '@/utils/google-drive'

export interface PendingUpload {
  id: string
  etag: string
  local: string
  base: string
  writeId: string
}

interface LocalState {
  catalog: string | null
  settings: string | null
}

interface LinkedDrive {
  driveClient: string
  driveRevision: DriveBackup | null
  drivePending: PendingUpload | null
}

interface DisabledDrive {
  driveStatus?: undefined
  driveClient?: string
  driveRevision?: never
  drivePending?: never
}

type DriveLink = LinkedDrive & (
  { driveStatus: 'paused'; drivePauseId: string }
  | { driveStatus: 'enabled' | 'file-changed' }
)

export type BrowserState = LocalState & (DriveLink | DisabledDrive)

type FileVersion = Pick<DriveBackup, 'id' | 'etag'> | null | undefined

export function sameDriveRevision(a: FileVersion, b: FileVersion) {
  return a?.id === b?.id && a?.etag === b?.etag
}

export interface StateChange<T> {
  result: T
  next?: BrowserState
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('c2tab', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('state')
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

function isStoredString(value: unknown): value is string | null {
  return value === null || typeof value === 'string'
}

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function hasText(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0
}

function isRevision(value: unknown): value is DriveBackup {
  return isObject(value) && hasText(value.id) && hasText(value.etag) && hasText(value.json)
    && (value.updatedAt === undefined || (typeof value.updatedAt === 'number' && Number.isFinite(new Date(value.updatedAt).getTime())))
}

function isPending(value: unknown): value is PendingUpload {
  return isObject(value) && hasText(value.id) && hasText(value.etag) && hasText(value.writeId) && hasText(value.base) && hasText(value.local)
}

function readRecord(value: unknown): BrowserState {
  if (value === undefined)
    return { catalog: null, settings: null }
  if (!isObject(value) || !isStoredString(value.catalog) || !isStoredString(value.settings))
    throw new Error('Invalid browser state')
  const { catalog, settings, driveStatus, driveClient, driveRevision, drivePending } = value
  if (hasText(driveClient) && (driveRevision === null || isRevision(driveRevision)) && (drivePending === null || isPending(drivePending))) {
    const linked = { catalog, settings, driveClient, driveRevision, drivePending }
    if (driveStatus === 'paused' && hasText(value.drivePauseId))
      return { ...linked, driveStatus, drivePauseId: value.drivePauseId }
    if (driveStatus === 'enabled' || driveStatus === 'file-changed')
      return { ...linked, driveStatus }
  }
  // An inactive connection can still have a receipt from a previous release.
  if (driveStatus === undefined && (driveClient === undefined || hasText(driveClient)) && drivePending === undefined)
    return { catalog, settings, driveClient }
  throw new Error('Invalid stored Drive sync state')
}

async function transact<T>(
  mode: 'readonly' | 'readwrite',
  change: (current: BrowserState) => StateChange<T>,
): Promise<StateChange<T>> {
  const db = await openDatabase()
  try {
    return await new Promise<StateChange<T>>((resolve, reject) => {
      const transaction = db.transaction('state', mode)
      const store = transaction.objectStore('state')
      const request = store.get('current')
      let outcome: StateChange<T>
      let failure: unknown
      request.onsuccess = () => {
        try {
          const current = readRecord(request.result)
          outcome = change(current)
          if (outcome.next)
            store.put(outcome.next, 'current')
        }
        catch (error) {
          failure = error
          transaction.abort()
        }
      }
      transaction.oncomplete = () => resolve(outcome)
      transaction.onabort = () => reject(failure ?? transaction.error ?? new Error('Browser storage transaction aborted'))
    })
  }
  finally {
    db.close()
  }
}

export async function readBrowserState() {
  const { result } = await transact('readonly', current => ({ result: current }))
  return result
}

export function changeBrowserState<T>(change: (current: BrowserState) => StateChange<T>) {
  return transact('readwrite', change)
}
