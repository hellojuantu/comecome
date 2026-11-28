import { defineStore } from 'pinia'
import { computed, readonly, ref, shallowRef } from 'vue'
import type { Category, Settings, Site } from '@/types'
import { copyBuiltInCatalog } from '@/domain/preset'
import { normalizeSettings } from '@/domain/settings'
import { addCategory, addGroup, addSite, readSiteTree } from '@/domain/site-tree'
import { parseStoredJson } from '@/domain/stored-json'

const catalogKey = 'cache'
const settingsKey = 'settings'
const catalogLock = 'c2tab.catalog'
const settingsLock = 'c2tab.settings'

export function readSavedSettings(): Settings {
  return normalizeSettings(parseStoredJson<unknown>(localStorage.getItem(settingsKey)))
}

export function readSavedCatalog() {
  const revision = localStorage.getItem(catalogKey)
  return { revision, catalog: readSiteTree(parseStoredJson<unknown>(revision)) }
}

export function readSavedState() {
  return navigator.locks.request(catalogLock, { mode: 'shared' }, () => ({
    catalog: readSavedCatalog().catalog,
    settings: readSavedSettings(),
  }))
}

async function withWriteLocks<T>(write: () => T): Promise<T> {
  return navigator.locks.request(catalogLock, () => navigator.locks.request(settingsLock, write))
}

function persistCatalog(revision: string | null) {
  if (revision === null)
    localStorage.removeItem(catalogKey)
  else
    localStorage.setItem(catalogKey, revision)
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
  const settings = shallowRef(readSavedSettings())
  const savedCatalog = ref(readSavedCatalog())

  function writeSettings(next: Settings) {
    localStorage.setItem(settingsKey, JSON.stringify(next))
    settings.value = next
  }

  function replaceCatalog(catalog: Category[] | undefined, preferences: Settings, previous: string | null) {
    const revision = catalog === undefined ? null : JSON.stringify(catalog)
    persistCatalog(revision)
    try {
      writeSettings(preferences)
    }
    catch (error) {
      persistCatalog(previous)
      throw error
    }
    savedCatalog.value = { revision, catalog }
  }

  function saveCustomCatalog(catalog: Category[], expectedRevision = savedCatalog.value.revision) {
    return withWriteLocks(() => {
      const previous = localStorage.getItem(catalogKey)
      if (previous !== expectedRevision)
        return false
      replaceCatalog(catalog, { ...readSavedSettings(), catalogSource: 'custom' }, previous)
      return true
    })
  }

  function addQuickBookmark(site: Pick<Site, 'name' | 'url'>) {
    return withWriteLocks(() => {
      const latest = readSavedCatalog()
      const catalog = latest.catalog ?? []
      const result = addQuickSite(catalog, site)
      if (typeof result === 'number')
        replaceCatalog(catalog, { ...readSavedSettings(), catalogSource: 'custom' }, latest.revision)
      return result
    })
  }

  function restoreSavedState(catalog: Category[] | undefined, preferences: Settings) {
    return withWriteLocks(() => replaceCatalog(catalog, normalizeSettings(preferences), localStorage.getItem(catalogKey)))
  }

  function savePreferences(changes: Partial<Settings>) {
    return withWriteLocks(() => {
      const next = normalizeSettings({ ...readSavedSettings(), ...changes })
      if (next.catalogSource !== 'custom') {
        writeSettings(next)
        return
      }
      const latest = readSavedCatalog()
      if (latest.catalog === undefined) {
        replaceCatalog(copyBuiltInCatalog(), next, latest.revision)
        return
      }
      writeSettings(next)
      savedCatalog.value = latest
    })
  }

  return {
    settings: readonly(settings),
    customCatalog: computed(() => savedCatalog.value.catalog),
    saveCustomCatalog,
    addQuickBookmark,
    savePreferences,
    restoreSavedState,
  }
})
