import type { Category, Group, Site } from '@/types'
import { copyPreset } from '@/domain/preset'
import { parseStoredJson } from '@/domain/stored-json'
import {
  addCategory,
  addGroup,
  addSite,
  deleteCategory,
  deleteGroup,
  deleteSite,
  updateCategory,
  updateGroup,
  updateSite,
} from '@/domain/site-tree'

function loadData(): Category[] | undefined {
  return parseStoredJson<Category[]>(localStorage.getItem('cache'))
}
export const useSiteStore = defineStore('site', () => {
  const data = ref<Category[]>(loadData() || copyPreset().data)
  const cateIndex = ref(0)

  const setCateIndex = (i: number) => cateIndex.value = i

  const cateList = computed(() => data.value.map(cate => ({ id: cate.id, name: cate.name })))
  const currentCateData = computed(() => data.value[cateIndex.value] || { groupList: [] })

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
  function cachingData() {
    localStorage.setItem('cache', JSON.stringify(data.value))
  }
  function setData(value: Category[]) {
    data.value = value
  }

  watch(data, () => {
    cachingData()
  }, { deep: true })

  return {
    data,
    cateIndex,
    cateList,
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
  }
})
