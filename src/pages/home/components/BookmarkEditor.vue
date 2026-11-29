<script setup lang="ts">
import { provide, watch } from 'vue'
import { useMessage } from 'naive-ui'
import { onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'
import Draggable from 'vuedraggable'
import { editableListKey } from './CatalogList.vue'
import SettingsActions from './SettingsActions.vue'
import SettingsContextAction from './SettingsContextAction.vue'
import SiteContainer from './SiteContainer.vue'
import { useSettingStore } from '@/stores/setting'
import { useSiteStore } from '@/stores/site'

provide(editableListKey, Draggable)

const settings = useSettingStore()
const { t } = settings
const siteStore = useSiteStore()
const message = useMessage()
let pending: Promise<void> | undefined

async function persist() {
  try {
    if (!await siteStore.saveEdits())
      message.warning(t('书签已更新。请刷新后再编辑。', 'Bookmarks changed. Reload before editing again.'))
  }
  catch {
    message.error(t('无法在此浏览器中保存书签。', 'This browser could not save your bookmarks.'))
  }
}

function saveChanges() {
  if (!pending && siteStore.hasUnsavedEdits()) {
    pending = persist().finally(() => {
      pending = undefined
    })
  }
  return pending
}

watch(() => settings.isDragging ? undefined : siteStore.data, (catalog) => {
  if (catalog)
    saveChanges()
}, { deep: true })
onBeforeRouteLeave(() => saveChanges())
onBeforeRouteUpdate(() => saveChanges())
</script>

<template>
  <div :aria-busy="siteStore.savingEdits" :inert="siteStore.savingEdits">
    <SiteContainer />
    <SettingsActions>
      <SettingsContextAction to="/setting/bookmarks/import">
        <template #icon>
          <span i-carbon:upload />
        </template>
        {{ t('导入与整理', 'Import & organize') }}
      </SettingsContextAction>
    </SettingsActions>
  </div>
</template>
