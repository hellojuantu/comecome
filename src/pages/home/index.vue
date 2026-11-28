<script setup lang="ts">
import { defineAsyncComponent } from 'vue'
import MainHeader from './components/MainHeader.vue'
import MainClock from './components/MainClock.vue'
import MainSearch from './components/MainSearch.vue'
import DailyBookmark from './components/DailyBookmark.vue'
import SiteContainer from './components/SiteContainer.vue'

defineOptions({ name: 'HomePage' })

const AboutComeCome = defineAsyncComponent(() => import('./components/AboutComeCome.vue'))
const MainSetting = defineAsyncComponent(() => import('./components/MainSetting.vue'))
const settingStore = useSettingStore()
const { t } = settingStore
const siteStore = useSiteStore()
const router = useRouter()

function saveBookmarks() {
  siteStore.saveEdits()
  router.push('/')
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
      <RouterLink to="/setting/bookmarks" exact-active-class="settings-current">
        {{ t('编辑书签', 'Edit bookmarks') }}
      </RouterLink>
      <RouterLink to="/setting/about" exact-active-class="settings-current">
        {{ t('关于', 'About') }}
      </RouterLink>
      <button v-if="settingStore.isEditingBookmarks" type="button" class="save-bookmarks" @click="saveBookmarks">
        {{ t('保存书签', 'Save bookmarks') }}
      </button>
    </nav>

    <div v-else class="start-tools">
      <MainClock />
      <MainSearch />
    </div>

    <AboutComeCome v-if="settingStore.isAbout" />
    <MainSetting v-else-if="settingStore.isSetting && !settingStore.isEditingBookmarks" />
    <template v-else>
      <p v-if="settingStore.isEditingBookmarks && settingStore.catalogSource !== 'custom' && siteStore.customCatalog" class="editor-source">
        {{ t('正在编辑自定义目录', 'Editing your custom catalog') }}
      </p>
      <SiteContainer />
    </template>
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

.editor-source {
  width: min(100%, 1050px);
  margin: 0 auto 12px;
  color: var(--text-c-1);
  font-size: 14px;
}

.save-bookmarks {
  align-self: center;
  margin-left: auto;
  min-height: 32px;
  padding: 0 12px;
  border-radius: 7px;
  background: var(--text-c);
  color: var(--main-bg-c);
  font: 600 13px/1 system-ui, sans-serif;
  cursor: pointer;
}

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
    }
  ]
}
</route>
