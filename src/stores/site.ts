import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import type { Category, Group, Settings, Site } from '@/types'
import { copyBuiltInCatalog } from '@/domain/preset'
import { parseStoredJson } from '@/domain/stored-json'
import {
  addCategory,
  addGroup,
  addSite,
  copySiteTree,
  deleteCategory,
  deleteGroup,
  deleteSite,
  readSiteTree,
  updateCategory,
  updateGroup,
  updateSite,
} from '@/domain/site-tree'
import { useSettingStore } from '@/stores/setting'

const catalogKey = 'cache'
const catalogLock = 'c2tab.catalog'

function persistCatalog(raw: string | null) {
  if (raw === null)
    localStorage.removeItem(catalogKey)
  else
    localStorage.setItem(catalogKey, raw)
}

function loadData(raw: string | null): Category[] | undefined {
  return readSiteTree(parseStoredJson<unknown>(raw))
}

export const useSiteStore = defineStore('site', () => {
  const settingStore = useSettingStore()
  const builtIn = copyBuiltInCatalog()
  let catalogCache = localStorage.getItem(catalogKey)
  const customCatalog = ref(loadData(catalogCache))
  const draft = ref<{
    revision: string | null
    initial: Category[]
    data: Category[]
    saving: boolean
  }>()
  const savingEdits = computed(() => draft.value?.saving ?? false)
  const visibleData = computed(() => settingStore.settings.catalogSource === 'custom'
    ? customCatalog.value ?? builtIn
    : builtIn)
  const data = computed(() => draft.value?.data ?? visibleData.value)
  const cateIndex = ref(0)
  const currentCateData = computed(() => data.value[cateIndex.value] ?? { groupList: [] })

  watch(() => settingStore.isEditingBookmarks, (editing) => {
    if (!editing) {
      draft.value = undefined
      return
    }
    const revision = localStorage.getItem(catalogKey)
    const initial = loadData(revision) ?? builtIn
    draft.value = { revision, initial, data: copySiteTree(initial), saving: false }
  }, { immediate: true, flush: 'sync' })

  function selectHomeCategory(index: number) {
    if (!draft.value)
      cateIndex.value = index
  }

  watch(() => settingStore.settings.catalogSource, () => selectHomeCategory(0))
  watch(() => data.value.length, (length) => {
    cateIndex.value = Math.min(cateIndex.value, Math.max(0, length - 1))
  }, { flush: 'sync' })

  const setCateIndex = (i: number) => cateIndex.value = i

  function addSiteAt(groupIndex: number, site: Omit<Site, 'id'> & { id?: number }) {
    return addSite(data.value, cateIndex.value, groupIndex, site)
  }
  function addGroupAt(group: Omit<Group, 'id'> & { id?: number }) {
    addGroup(data.value, cateIndex.value, group)
  }
  function addCate(cate: Omit<Category, 'id'> & { id?: number }) {
    addCategory(data.value, cate)
  }
  function updateSiteAt(groupIndex: number, siteIndex: number, site: Partial<Site>) {
    return updateSite(data.value, cateIndex.value, groupIndex, siteIndex, site)
  }
  function updateGroupAt(groupIndex: number, group: Partial<Group>) {
    updateGroup(data.value, cateIndex.value, groupIndex, group)
  }
  function updateCate(cate: Partial<Category>) {
    updateCategory(data.value, cateIndex.value, cate)
  }
  function deleteSiteAt(groupIndex: number, siteIndex: number) {
    deleteSite(data.value, cateIndex.value, groupIndex, siteIndex)
  }
  function deleteGroupAt(groupIndex: number) {
    deleteGroup(data.value, cateIndex.value, groupIndex)
  }
  function deleteCate() {
    deleteCategory(data.value, cateIndex.value)
  }
  function publishCatalog(raw: string | null, value?: Category[]) {
    catalogCache = raw
    customCatalog.value = value
  }

  function readSavedState() {
    return navigator.locks.request(catalogLock, { mode: 'shared' }, () => ({
      catalog: loadData(localStorage.getItem(catalogKey)),
      settings: settingStore.readSavedSettings(),
    }))
  }

  async function writeCatalog(value: Category[] | undefined, preferences: Partial<Settings>, previous: string | null) {
    const raw = value === undefined ? null : JSON.stringify(value)
    await settingStore.setSettings(preferences, (writePreferences) => {
      persistCatalog(raw)
      try {
        writePreferences()
      }
      catch (error) {
        persistCatalog(previous)
        throw error
      }
    })
    publishCatalog(raw, value)
  }

  async function saveCustomCatalog(value: Category[], expectedRevision = catalogCache): Promise<boolean> {
    return navigator.locks.request(catalogLock, async () => {
      const previous = localStorage.getItem(catalogKey)
      if (previous !== expectedRevision)
        return false
      await writeCatalog(value, { catalogSource: 'custom' }, previous)
      return true
    })
  }

  async function addQuickBookmark(site: Pick<Site, 'name' | 'url'>) {
    return navigator.locks.request(catalogLock, async () => {
      const previous = localStorage.getItem(catalogKey)
      const catalog = loadData(previous) ?? []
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
      const invalidField = addSite(catalog, categoryIndex, groupIndex, site)
      if (invalidField)
        return invalidField

      await writeCatalog(catalog, { catalogSource: 'custom' }, previous)
      selectHomeCategory(categoryIndex)
      return undefined
    })
  }

  async function restoreSavedState(value: Category[] | undefined, preferences: Settings): Promise<void> {
    return navigator.locks.request(catalogLock, async () => {
      await writeCatalog(value, preferences, localStorage.getItem(catalogKey))
      selectHomeCategory(0)
    })
  }

  async function savePreferences(changes: Partial<Settings>): Promise<void> {
    if ((changes.catalogSource ?? settingStore.readSavedSettings().catalogSource) !== 'custom')
      return settingStore.setSettings(changes)

    return navigator.locks.request(catalogLock, async () => {
      const previous = localStorage.getItem(catalogKey)
      const catalog = loadData(previous)
      if (catalog === undefined) {
        await writeCatalog(copySiteTree(builtIn), changes, previous)
      }
      else {
        await settingStore.setSettings(changes)
        publishCatalog(previous, catalog)
      }
    })
  }

  async function saveEdits(): Promise<boolean> {
    const session = draft.value
    if (!session || session.saving)
      return false
    session.saving = true
    try {
      return await saveCustomCatalog(copySiteTree(session.data), session.revision)
    }
    finally {
      session.saving = false
    }
  }

  function hasUnsavedEdits(): boolean {
    return draft.value !== undefined
      && JSON.stringify(draft.value.data) !== JSON.stringify(draft.value.initial)
  }

  return {
    data,
    cateIndex,
    visibleData,
    currentCateData,
    setCateIndex,
    addSite: addSiteAt,
    addGroup: addGroupAt,
    addCate,
    updateSite: updateSiteAt,
    updateGroup: updateGroupAt,
    updateCate,
    deleteSite: deleteSiteAt,
    deleteGroup: deleteGroupAt,
    deleteCate,
    customCatalog,
    savePreferences,
    readSavedState,
    restoreSavedState,
    saveCustomCatalog,
    addQuickBookmark,
    savingEdits,
    saveEdits,
    hasUnsavedEdits,
  }
})
