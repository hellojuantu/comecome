<script setup lang="ts">
import type { AsyncComponentLoader, Component } from 'vue'
import { computed, defineAsyncComponent } from 'vue'
import { useMessage } from 'naive-ui'
import { RouterLink, onBeforeRouteUpdate, useRouter } from 'vue-router'
import MainHeader from './components/MainHeader.vue'
import MainClock from './components/MainClock.vue'
import MainSearch from './components/MainSearch.vue'
import DailyBookmark from './components/DailyBookmark.vue'
import SiteContainer from './components/SiteContainer.vue'
import SettingsLoading from './components/SettingsLoading.vue'
import SettingsActions from './components/SettingsActions.vue'
import SettingsContextAction from './components/SettingsContextAction.vue'
import './components/toolkit.css'
import { useModalStore } from '@/stores/modal'
import { useSettingStore } from '@/stores/setting'
import { useSiteStore } from '@/stores/site'

defineOptions({ name: 'HomePage' })

function settingsPanel(loader: AsyncComponentLoader<Component>) {
  return defineAsyncComponent({ loader, loadingComponent: SettingsLoading, delay: 150 })
}

const AboutPage = settingsPanel(() => import('./components/AboutPage.vue'))
const MainSetting = settingsPanel(() => import('./components/MainSetting.vue'))
const BookmarkToolkit = settingsPanel(() => import('./components/BookmarkToolkit.vue'))
const CompanionToolkit = settingsPanel(() => import('./components/CompanionToolkit.vue'))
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
  return undefined
})

onBeforeRouteUpdate(async (to, from) => {
  if (to.name === 'bookmark-import' && from.name === 'edit-bookmarks' && siteStore.hasUnsavedEdits()
    && !window.confirm(t('放弃尚未保存的书签修改？', 'Discard your unsaved bookmark edits?')))
    return false
  if (to.name !== from.name && ['setting', 'edit-bookmarks', 'bookmark-import'].includes(String(to.name))) {
    try {
      await siteStore.refreshSavedState()
    }
    catch {
      message.error(t('无法读取此设备上的书签和设置。', 'Could not read the bookmarks and settings on this device.'))
      return false
    }
  }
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
      <SettingsContextAction class="settings-back" :to="{ name: settingsSubpage.parent }">
        <template #icon>
          <span i-carbon:arrow-left />
        </template>
        {{ settingsSubpage.backLabel }}
      </SettingsContextAction>
      <component :is="settingsSubpage.component" />
    </div>
    <AboutPage v-else-if="settingStore.isAbout" />
    <MainSetting v-else-if="settingStore.isSetting && !settingStore.isEditingBookmarks" />
    <div v-else :aria-busy="siteStore.savingEdits" :inert="siteStore.savingEdits">
      <SiteContainer />
      <SettingsActions v-if="settingStore.isEditingBookmarks" :saving="siteStore.savingEdits" @save="saveBookmarks">
        <template #context>
          <SettingsContextAction to="/setting/bookmarks/import">
            <template #icon>
              <span i-carbon:upload />
            </template>
            {{ t('导入与整理', 'Import & organize') }}
          </SettingsContextAction>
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

.settings-back { margin-bottom: .75rem; }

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
