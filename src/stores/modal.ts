export type ActionType = 'add' | 'update'
export type ActionTarget = 'cate' | 'group' | 'site'

const ACTION_NAME = {
  add: '添加',
  update: '编辑',
}
const TARGET_NAME = {
  cate: '分类',
  group: '分组',
  site: '网页',
}
export const useModalStore = defineStore('modal', () => {
  const modalVisible = ref(false)
  const action = ref<ActionType>('add')
  const target = ref<ActionTarget>('site')
  const title = computed(() => ACTION_NAME[action.value] + TARGET_NAME[target.value])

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
      inputValues.name = site.name
      inputValues.url = site.url
      inputValues.favicon = site.favicon ?? ''
      inputValues.bgColor = site.bgColor ?? ''
      return
    }
    if (actionTarget === 'group')
      inputValues.name = category.groupList[groupIndex].name
    else
      inputValues.name = category.name
  }

  let now = 0
  const commitHandler = {
    add: {
      site: () => siteStore.addSite(editGroupIndex.value, { id: now, ...inputValues }),
      group: () => siteStore.addGroup({ id: now, name: inputValues.name, siteList: [] }),
      cate: () => siteStore.addCate({ id: now, name: inputValues.name, groupList: [] }),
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
  let isCommit = false
  function handleCommit() {
    if (isCommit) {
      return
    }
    isCommit = true
    now = Date.now()
    commitHandler[action.value][target.value]()
    modalVisible.value = false
    setTimeout(() => isCommit = false, 1000)
  }
  function handleDelete() {
    deleteHandler[target.value]()
    modalVisible.value = false
    // If delete a cate, cateIndex--
    if (target.value === 'cate' && siteStore.cateIndex > 0) {
      siteStore.setCateIndex(siteStore.cateIndex - 1)
    }
  }
  function clearInput() {
    let key: keyof typeof inputValues
    for (key in inputValues) {
      inputValues[key] = ''
    }
  }

  return {
    modalVisible,
    action,
    target,
    title,
    inputValues,
    showModal,
    handleCancel,
    handleCommit,
    handleDelete,
    clearInput,
  }
})
