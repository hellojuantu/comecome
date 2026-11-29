export interface DriveRevision {
  id: string
  etag: string
  digest: string
  updatedAt?: number
}

export interface BrowserState {
  catalog: string | null
  settings: string | null
  driveUsed?: boolean
  driveRevision?: DriveRevision | null
}

type FileVersion = Pick<DriveRevision, 'id' | 'etag'> | null | undefined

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
  if ('driveUsed' in value && value.driveUsed === true)
    record.driveUsed = true
  if (record.driveUsed && 'driveRevision' in value) {
    const revision = value.driveRevision
    if (revision && typeof revision === 'object'
      && 'id' in revision && typeof revision.id === 'string'
      && 'etag' in revision && typeof revision.etag === 'string'
      && 'digest' in revision && typeof revision.digest === 'string' && /^[0-9a-f]{64}$/.test(revision.digest)) {
      record.driveRevision = { id: revision.id, etag: revision.etag, digest: revision.digest }
      if ('updatedAt' in revision && typeof revision.updatedAt === 'number' && Number.isFinite(new Date(revision.updatedAt).getTime()))
        record.driveRevision.updatedAt = revision.updatedAt
    }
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
