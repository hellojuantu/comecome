<script setup lang="ts">
import { provide } from 'vue'
import { useMessage } from 'naive-ui'
import { useRouter } from 'vue-router'
import Draggable from 'vuedraggable'
import { editableListKey } from './CatalogList.vue'
import SettingsActions from './SettingsActions.vue'
import SettingsContextAction from './SettingsContextAction.vue'
import SiteContainer from './SiteContainer.vue'
import { useSettingStore } from '@/stores/setting'
import { useSiteStore } from '@/stores/site'

provide(editableListKey, Draggable)

const { t } = useSettingStore()
const siteStore = useSiteStore()
const message = useMessage()
const router = useRouter()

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
  <div :aria-busy="siteStore.savingEdits" :inert="siteStore.savingEdits">
    <SiteContainer />
    <SettingsActions :saving="siteStore.savingEdits" @save="saveBookmarks">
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
</template>
