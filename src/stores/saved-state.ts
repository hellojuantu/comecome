import { defineStore } from 'pinia'
import { computed, shallowRef } from 'vue'
import { changeBrowserState, readBrowserState, sameDriveRevision } from './browser-state'
import type { BrowserState, DriveRevision, StateChange } from './browser-state'
import type { Category, Settings, Site } from '@/types'
import { copyBuiltInCatalog } from '@/domain/preset'
import { normalizeSettings } from '@/domain/settings'
import { addCategory, addGroup, addSite, readSiteTree } from '@/domain/site-tree'
import { parseStoredJson } from '@/domain/stored-json'

function decodeCatalog(raw: string | null) {
  return readSiteTree(parseStoredJson<unknown>(raw))
}

function decodeSettings(raw: string | null) {
  return normalizeSettings(parseStoredJson<unknown>(raw))
}

export async function readSavedState() {
  const record = await readBrowserState()
  return { record, catalog: decodeCatalog(record.catalog), settings: decodeSettings(record.settings) }
}

type DriveConnection = Pick<BrowserState, 'driveUsed' | 'driveRevision'>

export interface DriveRestore {
  expected: BrowserState
  revision: DriveRevision
}

function sameDriveConnection(current: DriveConnection, expected: DriveConnection) {
  return Boolean(current.driveUsed) === Boolean(expected.driveUsed)
    && sameDriveRevision(current.driveRevision, expected.driveRevision)
}

function addQuickSite(catalog: Category[], site: Pick<Site, 'name' | 'url'>) {
  let categoryIndex = catalog.findIndex(category => category.name === '快速收藏' && category.enName === 'Quick saves')
  if (categoryIndex === -1) {
    addCategory(catalog, { name: '快速收藏', enName: 'Quick saves', groupList: [] })
    categoryIndex = catalog.length - 1
  }
  const groups = catalog[categoryIndex].groupList
  let groupIndex = groups.findIndex(group => group.name === '链接' && group.enName === 'Links')
  if (groupIndex === -1) {
    addGroup(catalog, categoryIndex, { name: '链接', enName: 'Links', siteList: [] })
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

  async function refresh() {
    // An editor opened during a local save starts from the last committed snapshot.
    if (!pendingWrites)
      record.value = await readBrowserState()
  }

  async function write<T>(change: (current: BrowserState) => StateChange<T>): Promise<T> {
    pendingWrites++
    try {
      const committed = await changeBrowserState(change)
      if (committed.next)
        record.value = committed.next
      return committed.result
    }
    finally {
      pendingWrites--
    }
  }

  function customState(catalog: Category[], current: BrowserState): BrowserState {
    return {
      catalog: JSON.stringify(catalog),
      settings: JSON.stringify({ ...decodeSettings(current.settings), catalogSource: 'custom' }),
    }
  }

  function saveCustomCatalog(catalog: Category[], expectedRevision = revision.value) {
    return write(current => current.catalog === expectedRevision
      ? { result: true, next: customState(catalog, current) }
      : { result: false })
  }

  function addQuickBookmark(site: Pick<Site, 'name' | 'url'>) {
    return write((current) => {
      const catalog = decodeCatalog(current.catalog) ?? []
      const result = addQuickSite(catalog, site)
      return { result, next: typeof result === 'number' ? customState(catalog, current) : undefined }
    })
  }

  function restoreSavedState(catalog: Category[] | undefined, preferences: Settings, drive?: DriveRestore) {
    return write((current) => {
      if (drive && (current.catalog !== drive.expected.catalog || current.settings !== drive.expected.settings
        || !sameDriveConnection(current, drive.expected)
        || current.driveRevision?.digest !== drive.expected.driveRevision?.digest
        || current.driveRevision?.updatedAt !== drive.expected.driveRevision?.updatedAt))
        return { result: false }
      return {
        result: true,
        next: {
          catalog: catalog === undefined ? null : JSON.stringify(catalog),
          settings: JSON.stringify(normalizeSettings(preferences)),
          ...(drive && { driveUsed: true, driveRevision: drive.revision }),
        },
      }
    })
  }

  function savePreferences(changes: Partial<Settings>) {
    return write((current) => {
      const next = normalizeSettings({ ...decodeSettings(current.settings), ...changes })
      const seedCustom = next.catalogSource === 'custom' && decodeCatalog(current.catalog) === undefined
      return {
        result: undefined,
        next: { catalog: seedCustom ? JSON.stringify(copyBuiltInCatalog()) : current.catalog, settings: JSON.stringify(next) },
      }
    })
  }

  function rememberDrive(used: boolean, revision?: DriveRevision, expected?: DriveConnection) {
    const driveRevision = revision ? { id: revision.id, etag: revision.etag, updatedAt: revision.updatedAt, digest: revision.digest } : null
    return write((current) => {
      if (expected && !sameDriveConnection(current, expected))
        return { result: false }
      return { result: true, next: { ...current, driveUsed: used, driveRevision } }
    })
  }

  return { driveRevision: computed(() => record.value.driveRevision), driveUsed: computed(() => record.value.driveUsed === true), rememberDrive, settings, revision, customCatalog, refresh, saveCustomCatalog, addQuickBookmark, savePreferences, restoreSavedState }
})
