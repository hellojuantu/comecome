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
  const modalVisible = ref(false)
  const action = ref<ActionType>('add')
  const target = ref<ActionTarget>('site')
  const settingStore = useSettingStore()
  const title = computed(() => {
    const [zhAction, enAction] = ACTION_LABEL[action.value]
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
  let isCommit = false
  function handleCommit() {
    if (isCommit)
      return

    const invalidField = commitHandler[action.value][target.value]()
    if (invalidField)
      return invalidField

    isCommit = true
    modalVisible.value = false
    setTimeout(() => isCommit = false, 1000)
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
    showModal,
    handleCancel,
    handleCommit,
    handleDelete,
    clearInput,
  }
})
