export const useRenderStore = defineStore('render', () => {
  const siteGroupListKey = ref(0)

  function refreshSiteGroupList() {
    siteGroupListKey.value += 1
  }

  return {
    siteGroupListKey,
    refreshSiteGroupList,
  }
})
