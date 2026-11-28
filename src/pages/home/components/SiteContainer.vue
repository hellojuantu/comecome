<script setup lang="ts">
import { defineAsyncComponent } from 'vue'
import SiteNavBar from './SiteNavBar.vue'
import SiteGroupList from './SiteGroupList.vue'
import { useModalStore } from '@/stores/modal'
import { useSettingStore } from '@/stores/setting'

const settingStore = useSettingStore()
const modalStore = useModalStore()
const SiteModal = defineAsyncComponent(() => import('./SiteModal.vue'))
</script>

<template>
  <div :class="{ 'bookmark-editor': settingStore.isEditingBookmarks }" text="$text-c-1 dark:$text-dark-c-1" z-8>
    <SiteNavBar />
    <SiteGroupList />
    <SiteModal v-if="settingStore.isEditingBookmarks || modalStore.action === 'quick-add'" />
  </div>
</template>

<style scoped>
.bookmark-editor :deep(:is(.cate-tab, .group__handle, .site__handle)) {
  -webkit-user-select: none;
  user-select: none;
}
</style>
