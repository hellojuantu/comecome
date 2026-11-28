<script setup lang="ts">
import SiteNavBar from './SiteNavBar.vue'
import SiteGroupList from './SiteGroupList.vue'
import { defineAsyncComponent } from 'vue'

const settingStore = useSettingStore()
const SiteModal = defineAsyncComponent(() => import('./SiteModal.vue'))
</script>

<template>
  <div text="$text-c-1 dark:$text-dark-c-1" z-8>
    <SiteNavBar />
    <SiteGroupList />
    <SiteModal v-if="settingStore.isEditingBookmarks" />
  </div>
</template>
