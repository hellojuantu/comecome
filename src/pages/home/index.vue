<script setup lang="ts">
import type { AsyncComponentLoader, Component } from 'vue'
import { defineAsyncComponent, onMounted, provide, shallowReactive } from 'vue'
import { useMessage } from 'naive-ui'
import { RouterLink, onBeforeRouteUpdate, useRoute, useRouter } from 'vue-router'
import MainHeader from './components/MainHeader.vue'
import MainClock from './components/MainClock.vue'
import MainSearch from './components/MainSearch.vue'
import DailyBookmark from './components/DailyBookmark.vue'
import SiteContainer from './components/SiteContainer.vue'
import SettingsLoading from './components/SettingsLoading.vue'
import SettingsContextAction from './components/SettingsContextAction.vue'
import './components/toolkit.css'
import { driveProblems } from './drive-messages'
import { loadedFaviconsKey } from './loaded-favicons'
import type { Site } from '@/types'
import { useDriveBackupStore } from '@/stores/drive-backup'
import { useModalStore } from '@/stores/modal'
import { useSettingStore } from '@/stores/setting'
import { useSiteStore } from '@/stores/site'
import { offlineDrive } from '@/utils/google-drive'

defineOptions({ name: 'HomePage' })

provide(loadedFaviconsKey, shallowReactive(new WeakMap<Site, HTMLImageElement>()))

function settingsPanel(loader: AsyncComponentLoader<Component>) {
  return defineAsyncComponent({ loader, loadingComponent: SettingsLoading, delay: 150 })
}

const AboutPage = settingsPanel(() => import('./components/AboutPage.vue'))
const BookmarkEditor = settingsPanel(() => import('./components/BookmarkEditor.vue'))
const MainSetting = settingsPanel(() => import('./components/MainSetting.vue'))
const BookmarkToolkit = settingsPanel(() => import('./components/BookmarkToolkit.vue'))
const settingStore = useSettingStore()
const { t } = settingStore
const siteStore = useSiteStore()
const modalStore = useModalStore()
const drive = useDriveBackupStore()
const route = useRoute()
const router = useRouter()
const message = useMessage()

onMounted(async () => {
  const result = settingStore.driveCallback
  if (!result)
    return drive.resume()
  if (!offlineDrive)
    return

  const query = { ...route.query }
  delete query.drive
  await router.replace({ query })
  if (result === 'connected')
    await drive.connect('callback')
  else
    message.error(t(...driveProblems[result === 'denied' ? 'auth' : 'network']))
})

onBeforeRouteUpdate(async (to, from) => {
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
</script>

<template>
  <main class="page-content home-page">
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
      <RouterLink to="/setting/about" exact-active-class="settings-current">
        {{ t('关于', 'About') }}
      </RouterLink>
    </nav>

    <div v-else class="start-tools">
      <MainClock />
      <MainSearch @add-bookmark="modalStore.showQuickAdd" @open-settings="router.push('/setting')" />
    </div>

    <div v-if="settingStore.isBookmarkImport" class="settings-subpage">
      <SettingsContextAction class="settings-back" to="/setting/bookmarks">
        <template #icon>
          <span i-carbon:arrow-left />
        </template>
        {{ t('返回书签', 'Back to bookmarks') }}
      </SettingsContextAction>
      <BookmarkToolkit />
    </div>
    <AboutPage v-else-if="settingStore.isAbout" />
    <BookmarkEditor v-else-if="settingStore.isEditingBookmarks" />
    <MainSetting v-else-if="settingStore.isSetting" />
    <div v-else :aria-busy="siteStore.savingEdits" :inert="siteStore.savingEdits">
      <SiteContainer />
    </div>
    <DailyBookmark v-if="!settingStore.isSetting" />
  </main>
</template>

<style scoped>
.home-page {
  min-width: 0;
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
  font-weight: 550;
}

.settings-nav .settings-current {
  border-bottom-color: var(--text-c);
  color: var(--text-c);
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

  .start-tools {
    margin: 14px auto 22px;
  }
}
</style>
