import { defineStore } from 'pinia'
import { computed, reactive, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useSettingStore } from '@/stores/setting'
import { useSiteStore } from '@/stores/site'

export type ActionType = 'add' | 'update'
export type ActionTarget = 'cate' | 'group' | 'site'

const ACTION_LABEL = {
  add: ['添加', 'Add'],
  update: ['编辑', 'Edit'],
} as const

const TARGET_LABEL = {
  cate: ['分类', 'category'],
  group: ['分组', 'group'],
  site: ['站点', 'bookmark'],
} as const

export const useModalStore = defineStore('modal', () => {
  const route = useRoute()
  const modalVisible = ref(false)
  watch(() => route.path, handleCancel)
  const action = ref<ActionType | 'quick-add'>('add')
  const saving = ref(false)
  const error = ref<'name' | 'url' | 'favicon' | 'save'>()
  const target = ref<ActionTarget>('site')
  const settingStore = useSettingStore()
  const title = computed(() => {
    const [zhAction, enAction] = ACTION_LABEL[action.value === 'quick-add' ? 'add' : action.value]
    const [zhTarget, enTarget] = TARGET_LABEL[target.value]
    return settingStore.t(zhAction + zhTarget, `${enAction} ${enTarget}`)
  })

  const siteStore = useSiteStore()
  const editGroupIndex = ref(-1)
  const editSiteIndex = ref(-1)
  const inputValues = reactive({
    name: '',
    url: '',
    favicon: '',
    bgColor: '',
  })

  function showModal(actionType: ActionType, actionTarget: ActionTarget, groupIndex = -1, siteIndex = -1) {
    clearInput()
    error.value = undefined
    action.value = actionType
    target.value = actionTarget
    editGroupIndex.value = groupIndex
    editSiteIndex.value = siteIndex
    modalVisible.value = true
    if (actionType !== 'update')
      return
    const category = siteStore.data[siteStore.cateIndex]
    if (actionTarget === 'site') {
      const site = category.groupList[groupIndex].siteList[siteIndex]
      inputValues.name = settingStore.bookmarkLabel(site)
      inputValues.url = site.url
      inputValues.favicon = site.favicon ?? ''
      inputValues.bgColor = site.bgColor ?? ''
      return
    }
    const item = actionTarget === 'group' ? category.groupList[groupIndex] : category
    inputValues.name = settingStore.bookmarkLabel(item)
  }

  function showQuickAdd(url: string) {
    showModal('add', 'site')
    action.value = 'quick-add'
    inputValues.url = url
  }

  const commitHandler = {
    add: {
      site: () => siteStore.addSite(editGroupIndex.value, { ...inputValues }),
      group: () => siteStore.addGroup({ name: inputValues.name, siteList: [] }),
      cate: () => siteStore.addCate({ name: inputValues.name, groupList: [] }),
    },
    update: {
      site: () => siteStore.updateSite(editGroupIndex.value, editSiteIndex.value, { ...inputValues }),
      group: () => siteStore.updateGroup(editGroupIndex.value, { name: inputValues.name }),
      cate: () => siteStore.updateCate({ name: inputValues.name }),
    },
  }
  const deleteHandler = {
    site: () => siteStore.deleteSite(editGroupIndex.value, editSiteIndex.value),
    group: () => siteStore.deleteGroup(editGroupIndex.value),
    cate: () => siteStore.deleteCate(),
  }
  function handleCancel() {
    modalVisible.value = false
  }
  async function handleCommit() {
    if (!modalVisible.value || saving.value)
      return
    if (!inputValues.name.trim()) {
      error.value = 'name'
      return
    }

    saving.value = true
    try {
      const invalidField = action.value === 'quick-add'
        ? await siteStore.addQuickBookmark({ name: inputValues.name.trim(), url: inputValues.url })
        : commitHandler[action.value][target.value]()
      if (invalidField) {
        error.value = invalidField
        return
      }
      modalVisible.value = false
    }
    catch {
      error.value = 'save'
    }
    finally {
      saving.value = false
    }
  }
  function handleDelete() {
    deleteHandler[target.value]()
    modalVisible.value = false
    // If delete a cate, cateIndex--
    if (target.value === 'cate' && siteStore.cateIndex > 0)
      siteStore.setCateIndex(siteStore.cateIndex - 1)
  }
  function clearInput() {
    let key: keyof typeof inputValues
    for (key in inputValues)
      inputValues[key] = ''
  }

  return {
    modalVisible,
    action,
    target,
    title,
    inputValues,
    saving,
    error,
    showModal,
    showQuickAdd,
    handleCancel,
    handleCommit,
    handleDelete,
  }
})
