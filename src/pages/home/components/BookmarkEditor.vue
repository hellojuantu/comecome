<script setup lang="ts">
import { computed, h, mergeProps, provide, watch } from 'vue'
import { useMediaQuery } from '@vueuse/core'
import { useMessage } from 'naive-ui'
import { onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'
import Draggable from 'vuedraggable'
import { editableListKey } from './CatalogList.vue'
import SettingsActions from './SettingsActions.vue'
import SettingsContextAction from './SettingsContextAction.vue'
import SiteContainer from './SiteContainer.vue'
import { useSettingStore } from '@/stores/setting'
import { useSiteStore } from '@/stores/site'

const settings = useSettingStore()
const { t } = settings
const siteStore = useSiteStore()
const message = useMessage()
let pending: Promise<void> | undefined

const wideScreen = useMediaQuery('(min-width: 640px)')

function setDragging(active: boolean) {
  document.body.style.cursor = active ? 'pointer' : ''
  settings.setIsDragging(active)
}

const dragOptions = computed(() => ({
  animation: 200,
  ghostClass: 'ghost',
  forceFallback: true,
  delay: wideScreen.value ? 0 : 100,
  fallbackTolerance: 3,
  componentData: { tag: 'div', type: 'transition-group' },
  onStart: () => setDragging(true),
  onEnd: () => setDragging(false),
}))
provide(editableListKey, (props, slots) => h(Draggable, mergeProps(dragOptions.value, props), slots))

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
