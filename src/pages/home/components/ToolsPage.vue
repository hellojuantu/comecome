<script setup lang="ts">
import { defineAsyncComponent } from 'vue'

const { t } = useSettingStore()
const route = useRoute()
const workspaces = defineAsyncComponent(() => import('./WorkspaceToolkit.vue'))
const bookmarks = defineAsyncComponent(() => import('./BookmarkToolkit.vue'))
const prompts = defineAsyncComponent(() => import('./PromptToolkit.vue'))
const connections = defineAsyncComponent(() => import('./CompanionToolkit.vue'))
const pages = computed(() => [
  { id: 'workspaces', label: t('工作空间', 'Workspaces'), component: workspaces },
  { id: 'bookmarks', label: t('导入与整理', 'Import & organize'), component: bookmarks },
  { id: 'prompts', label: t('提示词库', 'Prompt library'), component: prompts },
  { id: 'connections', label: t('本机连接', 'Local connections'), component: connections },
])
const page = computed(() => pages.value.find(item => item.id === route.params.tool) ?? pages.value[0])
</script>

<template>
  <div class="tools-page">
    <nav :aria-label="t('工具页面', 'Tools pages')">
      <RouterLink
        v-for="item in pages"
        :key="item.id"
        :to="{ name: 'tools', params: { tool: item.id } }"
        :aria-current="page.id === item.id ? 'page' : undefined"
      >
        {{ item.label }}
      </RouterLink>
    </nav>
    <component :is="page.component" />
  </div>
</template>

<style scoped>
.tools-page {
  width: min(100%, 1050px);
  margin: auto;
  padding: 0 0 32px;
  color: var(--text-c);
}

nav {
  display: flex;
  flex-wrap: wrap;
  gap: 0 20px;
  margin: 0 0 23px;
  border-bottom: 1px solid color-mix(in srgb, var(--text-c) 15%, transparent);
}

nav a {
  padding: 11px 1px;
  border-bottom: 2px solid transparent;
  color: var(--text-c-1);
  font-size: 0.9375rem;
}

nav a[aria-current="page"] {
  border-bottom-color: var(--text-c);
  color: var(--text-c);
  font-weight: 650;
}

@media (max-width: 700px) {
  nav { column-gap: 14px; }
}
</style>
