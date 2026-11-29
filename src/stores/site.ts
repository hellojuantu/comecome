import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import type { Category, Group, Settings, Site } from '@/types'
import { copyBuiltInCatalog } from '@/domain/preset'
import {
  addCategory,
  addGroup,
  addSite,
  copySiteTree,
  deleteCategory,
  deleteGroup,
  deleteSite,
  updateCategory,
  updateGroup,
  updateSite,
} from '@/domain/site-tree'
import { readSavedState, useSavedStateStore } from '@/stores/saved-state'
import type { DriveRestore } from '@/stores/saved-state'
import { useSettingStore } from '@/stores/setting'

export const useSiteStore = defineStore('site', () => {
  const settingStore = useSettingStore()
  const builtIn = copyBuiltInCatalog()
  const saved = useSavedStateStore()
  const draft = ref<{
    revision: string | null
    initial: Category[]
    data: Category[]
    saving: boolean
  }>()
  const savingEdits = computed(() => draft.value?.saving ?? false)
  const visibleData = computed(() => settingStore.settings.catalogSource === 'custom'
    ? saved.customCatalog ?? builtIn
    : builtIn)
  const data = computed(() => draft.value?.data ?? visibleData.value)
  const cateIndex = ref(0)
  const currentCateData = computed(() => data.value[cateIndex.value] ?? { groupList: [] })

  watch(() => settingStore.isEditingBookmarks, (editing) => {
    if (!editing) {
      draft.value = undefined
      return
    }
    const initial = saved.customCatalog ?? builtIn
    draft.value = { revision: saved.revision, initial, data: copySiteTree(initial), saving: false }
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
    const deletedIndex = cateIndex.value
    deleteCategory(data.value, deletedIndex)
    cateIndex.value = Math.max(0, deletedIndex - 1)
  }
  async function addQuickBookmark(site: Pick<Site, 'name' | 'url'>) {
    const result = await saved.addQuickBookmark(site)
    if (typeof result !== 'number')
      return result
    selectHomeCategory(result)
  }

  async function restoreSavedState(value: Category[] | undefined, preferences: Settings, drive?: DriveRestore) {
    const restored = await saved.restoreSavedState(value, preferences, drive)
    if (restored)
      selectHomeCategory(0)
    return restored
  }

  async function saveEdits(): Promise<boolean> {
    const session = draft.value
    if (!session || session.saving)
      return false
    session.saving = true
    try {
      const snapshot = copySiteTree(session.data)
      if (!await saved.saveCustomCatalog(snapshot, session.revision)) {
        session.data = copySiteTree(session.initial)
        return false
      }
      session.initial = snapshot
      session.revision = JSON.stringify(snapshot)
      return true
    }
    catch (error) {
      session.data = copySiteTree(session.initial)
      throw error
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
    committedRevision: computed(() => saved.revision),
    customCatalog: computed(() => saved.customCatalog),
    savePreferences: saved.savePreferences,
    readSavedState,
    refreshSavedState: saved.refresh,
    restoreSavedState,
    saveCustomCatalog: saved.saveCustomCatalog,
    addQuickBookmark,
    savingEdits,
    saveEdits,
    hasUnsavedEdits,
  }
})
