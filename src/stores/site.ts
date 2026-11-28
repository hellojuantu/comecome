import type { Category, Group, Site } from '@/types'
import { copyPreset } from '@/domain/preset'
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

const catalogKey = 'cache'

function loadData(raw: string | null): Category[] | undefined {
  return readSiteTree(parseStoredJson<unknown>(raw))
}

export const useSiteStore = defineStore('site', () => {
  const settingStore = useSettingStore()
  const builtIn = copyPreset().data
  let catalogCache = localStorage.getItem(catalogKey)
  const customCatalog = ref(loadData(catalogCache))
  const draft = ref<Category[]>()
  const visibleData = computed(() => settingStore.settings.catalogSource === 'custom'
    ? customCatalog.value ?? builtIn
    : builtIn)
  const data = computed(() => draft.value ?? visibleData.value)
  const cateIndex = ref(0)
  const currentCateData = computed(() => data.value[cateIndex.value] ?? { groupList: [] })

  watch(() => settingStore.isEditingBookmarks, (editing) => {
    draft.value = editing ? copySiteTree(customCatalog.value ?? visibleData.value) : undefined
  }, { immediate: true, flush: 'sync' })

  watch(() => settingStore.settings.catalogSource, () => {
    cateIndex.value = 0
  })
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
  function setCustomCatalog(value?: Category[]) {
    const raw = value === undefined ? null : JSON.stringify(value)
    if (raw === null)
      localStorage.removeItem(catalogKey)
    else
      localStorage.setItem(catalogKey, raw)
    catalogCache = raw
    customCatalog.value = value
  }

  function readSavedCatalog(): Category[] | undefined {
    return loadData(localStorage.getItem(catalogKey))
  }

  function saveCustomCatalog(value: Category[]): boolean {
    if (localStorage.getItem(catalogKey) !== catalogCache)
      return false
    setCustomCatalog(value)
    settingStore.setSettings({ catalogSource: 'custom' })
    return true
  }

  function startCustomCatalog() {
    if (customCatalog.value !== undefined)
      return

    const raw = localStorage.getItem(catalogKey)
    const saved = loadData(raw)
    if (saved) {
      catalogCache = raw
      customCatalog.value = saved
    }
    else {
      setCustomCatalog(copySiteTree(visibleData.value))
    }
  }

  function saveEdits(): boolean {
    return draft.value !== undefined && saveCustomCatalog(draft.value)
  }

  function hasUnsavedEdits(): boolean {
    return draft.value !== undefined
      && JSON.stringify(draft.value) !== JSON.stringify(customCatalog.value ?? visibleData.value)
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
    startCustomCatalog,
    setCustomCatalog,
    readSavedCatalog,
    saveCustomCatalog,
    saveEdits,
    hasUnsavedEdits,
  }
})
