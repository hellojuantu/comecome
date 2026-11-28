<script setup lang="ts">
import { defineAsyncComponent } from 'vue'
import './toolkit.css'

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
const navigation = ref<HTMLElement>()
watch([() => page.value.id, navigation], () => {
  const nav = navigation.value
  const active = nav?.querySelector<HTMLElement>('[aria-current="page"]')
  if (!nav || !active)
    return
  const offset = active.offsetLeft - nav.scrollLeft
  if (offset < 0 || offset + active.offsetWidth > nav.clientWidth)
    nav.scrollLeft += offset - (nav.clientWidth - active.offsetWidth) / 2
}, { flush: 'post' })
</script>

<template>
  <div class="tools-page">
    <nav ref="navigation" :aria-label="t('工具页面', 'Tools pages')">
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
  width: min(100%, 65.625rem);
  margin: 0 auto;
  padding-bottom: 2rem;
  color: var(--text-c);
}

nav {
  position: relative;
  display: flex;
  gap: clamp(.875rem, 2vw, 1.5rem);
  margin-bottom: clamp(1.4rem, 3vw, 2rem);
  overflow-x: auto;
  scrollbar-width: thin;
  border-bottom: 1px solid var(--tool-line);
}

nav a {
  flex: none;
  padding: .75rem .0625rem;
  border-bottom: 2px solid transparent;
  color: var(--text-c-1);
  font-size: .9375rem;
}

nav a[aria-current="page"] {
  border-bottom-color: var(--text-c);
  color: var(--text-c);
  font-weight: 650;
}

nav a:focus-visible {
  outline: 2px solid currentColor;
  outline-offset: -2px;
}
</style>
