<script setup lang="ts">
import { defineAsyncComponent } from 'vue'
import { useMessage } from 'naive-ui'
import { onBeforeRouteUpdate } from 'vue-router'
import MainHeader from './components/MainHeader.vue'
import MainClock from './components/MainClock.vue'
import MainSearch from './components/MainSearch.vue'
import DailyBookmark from './components/DailyBookmark.vue'
import SiteContainer from './components/SiteContainer.vue'
import SettingsActions from './components/SettingsActions.vue'
import './components/toolkit.css'
import { useModalStore } from '@/stores/modal'
import { useSettingStore } from '@/stores/setting'
import { useSiteStore } from '@/stores/site'

defineOptions({ name: 'HomePage' })

const AboutPage = defineAsyncComponent(() => import('./components/AboutPage.vue'))
const MainSetting = defineAsyncComponent(() => import('./components/MainSetting.vue'))
const BookmarkToolkit = defineAsyncComponent(() => import('./components/BookmarkToolkit.vue'))
const CompanionToolkit = defineAsyncComponent(() => import('./components/CompanionToolkit.vue'))
const settingStore = useSettingStore()
const { t } = settingStore
const siteStore = useSiteStore()
const modalStore = useModalStore()
const router = useRouter()
const message = useMessage()
const settingsSubpage = computed(() => {
  if (settingStore.isBookmarkImport) {
    return {
      component: BookmarkToolkit,
      parent: 'edit-bookmarks',
      backLabel: t('返回书签', 'Back to bookmarks'),
    }
  }
  if (settingStore.isConnections) {
    return {
      component: CompanionToolkit,
      parent: 'settings-about',
      backLabel: t('返回关于', 'Back to About'),
    }
  }
})

onBeforeRouteUpdate((to, from) => {
  if (to.name === 'bookmark-import' && from.name === 'edit-bookmarks' && siteStore.hasUnsavedEdits())
    return window.confirm(t('放弃尚未保存的书签修改？', 'Discard your unsaved bookmark edits?'))
})

async function saveBookmarks() {
  if (siteStore.savingEdits)
    return
  const draft = siteStore.data
  try {
    const saved = await siteStore.saveEdits()
    if (draft !== siteStore.data)
      return
    if (saved)
      await router.push('/')
    else
      message.warning(t('书签已更新。请刷新后再编辑。', 'Bookmarks changed. Reload before editing again.'))
  }
  catch {
    if (draft === siteStore.data)
      message.error(t('无法在此浏览器中保存书签。', 'This browser could not save your bookmarks.'))
  }
}
</script>

<template>
  <main class="mobile-doc home-page">
    <MainHeader />
    <nav
      v-if="settingStore.isSetting"
      class="settings-nav"
      :aria-label="t('设置页面', 'Settings pages')"
    >
      <RouterLink to="/setting" exact-active-class="settings-current">
        {{ t('偏好设置', 'Preferences') }}
      </RouterLink>
      <RouterLink to="/setting/bookmarks" exact-active-class="settings-current" :class="{ 'settings-current': settingStore.isBookmarkImport }">
        {{ t('编辑书签', 'Edit bookmarks') }}
      </RouterLink>
      <RouterLink to="/setting/about" exact-active-class="settings-current" :class="{ 'settings-current': settingStore.isConnections }">
        {{ t('关于', 'About') }}
      </RouterLink>
    </nav>

    <div v-else class="start-tools">
      <MainClock />
      <MainSearch @add-bookmark="modalStore.showQuickAdd" @open-settings="router.push('/setting')" />
    </div>

    <div v-if="settingsSubpage" class="settings-subpage">
      <RouterLink class="settings-context-action" :to="{ name: settingsSubpage.parent }">
        <span i-carbon:arrow-left aria-hidden="true" />{{ settingsSubpage.backLabel }}
      </RouterLink>
      <component :is="settingsSubpage.component" />
    </div>
    <AboutPage v-else-if="settingStore.isAbout" />
    <MainSetting v-else-if="settingStore.isSetting && !settingStore.isEditingBookmarks" />
    <div v-else :aria-busy="siteStore.savingEdits" :inert="siteStore.savingEdits">
      <SiteContainer />
      <SettingsActions v-if="settingStore.isEditingBookmarks" :saving="siteStore.savingEdits" @save="saveBookmarks">
        <template #context>
          <RouterLink class="settings-context-action" to="/setting/bookmarks/import">
            <span i-carbon:upload aria-hidden="true" />{{ t('导入与整理', 'Import & organize') }}
          </RouterLink>
        </template>
      </SettingsActions>
    </div>
    <DailyBookmark v-if="!settingStore.isSetting && settingStore.settings.showBanner" />
  </main>
</template>

<style scoped>
.home-page {
  min-width: 0;
  padding: 26px 20px;
  border-radius: 18px;
  background: var(--main-bg-c);
}

.start-tools {
  margin: 20px auto 28px;
}

.start-tools > :deep(.search-wrap) {
  margin: 17px auto 0;
}

.settings-nav {
  display: flex;
  gap: 20px;
  width: min(100%, 1050px);
  margin: 0 auto 23px;
  border-bottom: 1px solid color-mix(in srgb, var(--text-c) 15%, transparent);
}

.settings-nav a {
  padding: 11px 1px;
  border-bottom: 2px solid transparent;
  color: var(--text-c-1);
  font-size: 15px;
}

.settings-nav .settings-current {
  border-bottom-color: var(--text-c);
  color: var(--text-c);
  font-weight: 650;
}

.settings-subpage {
  width: min(100%, 65.625rem);
  margin: 0 auto;
  padding-bottom: 1.5rem;
}

.home-page :deep(.settings-context-action) {
  display: inline-flex;
  align-items: center;
  gap: .45rem;
  width: fit-content;
  min-height: 2.75rem;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: pointer;
  font: inherit;
  color: var(--text-c-1);
  font-size: .875rem;
}

.home-page :deep(.settings-context-action:hover) { color: var(--text-c); }
.home-page :deep(.settings-context-action:focus-visible) { outline: 2px solid currentColor; outline-offset: 2px; }
.settings-subpage > .settings-context-action { margin-bottom: .75rem; }

@media (max-width: 700px) {
  .settings-nav {
    flex-wrap: wrap;
    gap: 4px 14px;
  }

  .home-page {
    padding: 13px 12px 24px;
  }

  .start-tools {
    margin: 14px auto 22px;
  }
}
</style>

<route lang="json">
{
  "path": "/",
  "children": [
    {
      "name": "setting",
      "path": "setting",
      "component": "@/components/Blank.vue"
    },
    {
      "name": "edit-bookmarks",
      "path": "setting/bookmarks",
      "component": "@/components/Blank.vue"
    },
    {
      "name": "settings-about",
      "path": "setting/about",
      "component": "@/components/Blank.vue"
    },
    {
      "name": "bookmark-import",
      "path": "setting/bookmarks/import",
      "component": "@/components/Blank.vue"
    },
    {
      "name": "settings-connections",
      "path": "setting/connections",
      "component": "@/components/Blank.vue"
    }
  ]
}
</route>
