import type { DriveBackup } from '@/utils/google-drive'

export interface PendingUpload {
  id: string
  etag: string
  local: string
  base: string
  writeId: string
}

export interface BrowserState {
  catalog: string | null
  settings: string | null
  driveClient?: string
  driveUsed?: boolean
  driveRevision?: DriveBackup | null
  drivePending?: PendingUpload | null
}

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

function readRecord(value: unknown): BrowserState {
  if (value === undefined)
    return { catalog: null, settings: null }
  if (!value || typeof value !== 'object'
    || !('catalog' in value) || !isStoredString(value.catalog)
    || !('settings' in value) || !isStoredString(value.settings))
    throw new Error('Invalid browser state')
  const record: BrowserState = { catalog: value.catalog, settings: value.settings }
  if ('driveClient' in value && typeof value.driveClient === 'string')
    record.driveClient = value.driveClient
  if ('driveUsed' in value && value.driveUsed === true)
    record.driveUsed = true
  if (record.driveUsed && 'driveRevision' in value) {
    const revision = value.driveRevision
    if (revision && typeof revision === 'object'
      && 'id' in revision && typeof revision.id === 'string'
      && 'etag' in revision && typeof revision.etag === 'string'
      && 'json' in revision && typeof revision.json === 'string') {
      record.driveRevision = { id: revision.id, etag: revision.etag, json: revision.json }
      if ('updatedAt' in revision && typeof revision.updatedAt === 'number' && Number.isFinite(new Date(revision.updatedAt).getTime()))
        record.driveRevision.updatedAt = revision.updatedAt
    }
  }
  if (record.driveUsed && 'drivePending' in value) {
    const pending = value.drivePending
    if (pending && typeof pending === 'object'
      && 'id' in pending && typeof pending.id === 'string'
      && 'etag' in pending && typeof pending.etag === 'string'
      && 'base' in pending && typeof pending.base === 'string'
      && 'writeId' in pending && typeof pending.writeId === 'string'
      && 'local' in pending && typeof pending.local === 'string')
      record.drivePending = { id: pending.id, etag: pending.etag, base: pending.base, local: pending.local, writeId: pending.writeId }
  }
  return record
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
          if (outcome.next) {
            outcome.next = { ...current, ...outcome.next }
            store.put(outcome.next, 'current')
          }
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
