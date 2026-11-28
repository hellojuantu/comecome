import type { Category, Group, Site } from '@/types'
import { filterCatalog, restoreCatalogMetadata } from '@/domain/catalog'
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

function loadData(): Category[] | undefined {
  return readSiteTree(parseStoredJson<unknown>(localStorage.getItem('cache')))
}
export const useSiteStore = defineStore('site', () => {
  const settingStore = useSettingStore()
  const factory = copyPreset().data
  const cached = loadData()
  const saved = ref(cached ? restoreCatalogMetadata(cached, factory) : factory)
  const draft = ref<Category[]>()
  const data = computed(() => draft.value ?? saved.value)
  const cateIndex = ref(0)

  watch(() => settingStore.isEditingBookmarks, (editing) => {
    draft.value = editing ? copySiteTree(saved.value) : undefined
    cateIndex.value = Math.min(cateIndex.value, Math.max(0, data.value.length - 1))
  }, { immediate: true, flush: 'sync' })

  const setCateIndex = (i: number) => cateIndex.value = i

  const visibleData = computed(() => filterCatalog(saved.value, settingStore.catalogSource))
  const currentCateData = computed(() => {
    const source = settingStore.isEditingBookmarks ? data.value : visibleData.value
    return source[cateIndex.value] ?? { groupList: [] }
  })

  function addSiteAt(groupIndex: number, site: Omit<Site, 'id'> & { id?: number }) {
    addSite(data.value, cateIndex.value, groupIndex, site)
  }
  function addGroupAt(group: Omit<Group, 'id'> & { id?: number }) {
    addGroup(data.value, cateIndex.value, group)
  }
  function addCate(cate: Omit<Category, 'id'> & { id?: number }) {
    addCategory(data.value, cate)
  }
  function updateSiteAt(groupIndex: number, siteIndex: number, site: Partial<Site>) {
    updateSite(data.value, cateIndex.value, groupIndex, siteIndex, site)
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
  function saveEdits() {
    if (draft.value)
      saved.value = draft.value
  }

  function setData(value: Category[]) {
    saved.value = restoreCatalogMetadata(value, factory)
  }

  watch(saved, value => localStorage.setItem('cache', JSON.stringify(value)))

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
    setData,
    saveEdits,
  }
})
