import { defineStore } from 'pinia'
import { computed, shallowRef } from 'vue'
import { changeBrowserState, readBrowserState, sameDriveRevision } from './browser-state'
import type { BrowserState, PendingUpload, StateChange } from './browser-state'
import type { Backup, BackupFormat } from '@/domain/backup'
import { decodeBackupCatalog, decodeBackupContents, prepareSyncCatalog, readBackupSettings } from '@/domain/backup'
import type { DriveBackup, DriveIntent } from '@/utils/google-drive'
import type { Category, Settings, Site } from '@/types'
import { copyBuiltInCatalog } from '@/domain/preset'
import { normalizeSettings } from '@/domain/settings'
import { addCategory, addGroup, addSite, builtInDestinationIds, createSiteIdAllocator, readSiteTree } from '@/domain/site-tree'
import { parseStoredJson } from '@/domain/stored-json'

function decodeCatalog(raw: string | null) {
  return readSiteTree(parseStoredJson<unknown>(raw))
}

function decodeSettings(raw: string | null) {
  return normalizeSettings(parseStoredJson<unknown>(raw))
}

function storedSettings(raw: string | null): unknown {
  return raw === null ? normalizeSettings() : parseStoredJson<unknown>(raw)
}

function storedCatalog(raw: string | null): unknown {
  if (raw === null)
    return null
  const data = parseStoredJson<unknown>(raw)
  if (data === null)
    throw new Error('Invalid stored catalog')
  return data
}

export function localBackupSnapshot(record: BrowserState, format: BackupFormat): Backup {
  return decodeBackupContents(storedCatalog(record.catalog), storedSettings(record.settings), format)
}

export async function readSavedCatalog() {
  const { catalog: rawRevision } = await readBrowserState()
  return { catalog: decodeBackupCatalog(storedCatalog(rawRevision)), rawRevision }
}

export async function readSavedBackup(): Promise<Backup> {
  return localBackupSnapshot(await readBrowserState(), 'manual')
}

export function matchesSnapshot(current: BrowserState, expected: BrowserState) {
  return current.catalog === expected.catalog && current.settings === expected.settings
    && current.driveStatus === expected.driveStatus && current.driveClient === expected.driveClient
    && sameDriveRevision(current.driveRevision, expected.driveRevision)
    && current.drivePending?.writeId === expected.drivePending?.writeId
}

function addQuickSite(catalog: Category[], site: Pick<Site, 'name' | 'url'>) {
  const newId = createSiteIdAllocator(catalog)
  let categoryIndex = catalog.findIndex(category => category.name === '快速收藏' && category.enName === 'Quick saves')
  if (categoryIndex === -1) {
    addCategory(catalog, { id: newId(builtInDestinationIds.quickSaves), name: '快速收藏', enName: 'Quick saves', groupList: [] })
    categoryIndex = catalog.length - 1
  }
  const groups = catalog[categoryIndex].groupList
  let groupIndex = groups.findIndex(group => group.name === '链接' && group.enName === 'Links')
  if (groupIndex === -1) {
    addGroup(catalog, categoryIndex, { id: newId(builtInDestinationIds.quickLinks), name: '链接', enName: 'Links', siteList: [] })
    groupIndex = groups.length - 1
  }
  return addSite(catalog, categoryIndex, groupIndex, site) ?? categoryIndex
}

export const useSavedStateStore = defineStore('saved-state', () => {
  const record = shallowRef<BrowserState>({ catalog: null, settings: null })
  const revision = computed(() => record.value.catalog)
  const customCatalog = computed(() => decodeCatalog(revision.value))
  const settings = computed(() => decodeSettings(record.value.settings))
  let pendingWrites = 0

  async function refresh(waitForWrites = false) {
    // An editor opened during a local save starts from the last committed snapshot.
    const previous = record.value
    if (pendingWrites && !waitForWrites)
      return previous
    const committed = await readBrowserState()
    if (!pendingWrites && record.value === previous)
      record.value = committed
    return committed
  }

  async function write<T>(change: (current: BrowserState) => StateChange<T>): Promise<T> {
    pendingWrites++
    try {
      const committed = await changeBrowserState((current) => {
        const mutation = change(current)
        const next = mutation.next
        if (next?.catalog && next.driveStatus === 'enabled' && (current.driveStatus !== 'enabled' || next.catalog !== current.catalog)) {
          const catalog = decodeCatalog(next.catalog)
          if (!catalog)
            throw new Error('Invalid catalog for synchronization')
          const prepared = prepareSyncCatalog(catalog)
          if (prepared !== catalog)
            next.catalog = JSON.stringify(prepared)
        }
        return mutation
      })
      if (committed.next)
        record.value = committed.next
      return committed.result
    }
    finally {
      pendingWrites--
    }
  }

  function customState(current: BrowserState, catalog: Category[], settings: Settings): BrowserState {
    return {
      ...current,
      catalog: JSON.stringify(catalog),
      settings: JSON.stringify({ ...settings, catalogSource: 'custom' }),
    }
  }

  function saveCustomCatalog(catalog: Category[], expectedRevision = revision.value) {
    return write((current) => {
      if (current.catalog !== expectedRevision)
        return { result: false }
      const backup = localBackupSnapshot(current, 'manual')
      return { result: true, next: customState(current, catalog, backup.settings) }
    })
  }

  function addQuickBookmark(site: Pick<Site, 'name' | 'url'>) {
    return write((current) => {
      const backup = localBackupSnapshot(current, 'manual')
      const catalog = backup.data ?? []
      const result = addQuickSite(catalog, site)
      return { result, next: typeof result === 'number' ? customState(current, catalog, backup.settings) : undefined }
    })
  }

  function restoreSavedState(catalog: Category[] | undefined, preferences: Settings) {
    return write(current => ({
      result: undefined,
      next: { ...current, catalog: catalog ? JSON.stringify(catalog) : null, settings: JSON.stringify(normalizeSettings(preferences)) },
    }))
  }

  function savePreferences(changes: Partial<Settings>) {
    return write((current) => {
      const settings = readBackupSettings(storedSettings(current.settings))
      const next = normalizeSettings({ ...settings, ...changes })
      const seedCustom = next.catalogSource === 'custom' && current.catalog === null
      return {
        result: undefined,
        next: { ...current, catalog: seedCustom ? JSON.stringify(copyBuiltInCatalog()) : current.catalog, settings: JSON.stringify(next) },
      }
    })
  }

  function prepareUpload(expected: BrowserState, pending: PendingUpload) {
    return write((current) => {
      if (current.driveStatus !== 'enabled' || !matchesSnapshot(current, expected))
        return { result: undefined }
      if (current.drivePending?.writeId === pending.writeId)
        return { result: current }
      const next = { ...current, drivePending: pending }
      return { result: next, next }
    })
  }

  function completeSync(expected: BrowserState, backup: Backup, file: DriveBackup | null) {
    return write((current) => {
      if (current.driveStatus !== 'enabled' || !matchesSnapshot(current, expected))
        return { result: false }
      const catalog = backup.data === null ? null : JSON.stringify(backup.data)
      const settings = JSON.stringify(backup.settings)
      if (!current.drivePending && current.catalog === catalog && current.settings === settings
        && sameDriveRevision(current.driveRevision, file) && current.driveRevision?.updatedAt === file?.updatedAt)
        return { result: true }
      return { result: true, next: { ...current, catalog, settings, driveRevision: file, drivePending: null } }
    })
  }

  const driveIntent = computed<DriveIntent>(() => {
    const current = record.value
    if (current.driveStatus === 'paused')
      return `resume:${current.drivePauseId}`
    return current.driveStatus === 'file-changed' ? 'rebind' : 'connect'
  })

  function enableDrive(intent: DriveIntent) {
    return write((current) => {
      if (current.driveStatus === 'enabled')
        return { result: true }
      if (current.driveStatus === 'paused') {
        const { drivePauseId, ...link } = current
        return intent === `resume:${drivePauseId}` ? { result: true, next: { ...link, driveStatus: 'enabled' } } : { result: false }
      }
      if (intent !== (current.driveStatus === 'file-changed' ? 'rebind' : 'connect'))
        return { result: false }
      return { result: true, next: { ...current, driveStatus: 'enabled', driveClient: current.driveClient ?? crypto.randomUUID(), driveRevision: null, drivePending: null } }
    })
  }

  function pauseDrive(...pause: ['paused'] | ['file-changed', BrowserState]) {
    const [status, expected] = pause
    return write((current) => {
      if (current.driveStatus !== 'enabled' || (expected && !matchesSnapshot(current, expected)))
        return { result: false }
      const next: BrowserState = status === 'paused'
        ? { ...current, driveStatus: status, drivePauseId: crypto.randomUUID() }
        : { ...current, driveStatus: status }
      return { result: true, next }
    })
  }

  function disconnectDrive() {
    return write(({ catalog, settings, driveClient }) => ({ result: undefined, next: { catalog, settings, driveClient } }))
  }

  return { driveIntent, driveRevision: computed(() => record.value.driveRevision), driveStatus: computed(() => record.value.driveStatus), prepareUpload, completeSync, enableDrive, pauseDrive, disconnectDrive, settings, revision, customCatalog, refresh, saveCustomCatalog, addQuickBookmark, savePreferences, restoreSavedState }
})
