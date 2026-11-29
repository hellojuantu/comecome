<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue'
import { syncChangeNotice } from '../drive-messages'
import DriveSyncSettings from './DriveSyncSettings.vue'
import ConfirmationDialog from './ConfirmationDialog.vue'
import { readBackup, writeBackup } from '@/domain/backup'
import type { Backup } from '@/domain/backup'
import { useSettingStore } from '@/stores/setting'
import { useSiteStore } from '@/stores/site'

const settingStore = useSettingStore()
const siteStore = useSiteStore()
const { t } = settingStore
const importButton = ref<HTMLButtonElement>()
const fileInput = ref<HTMLInputElement | null>(null)
const status = ref('')
const pendingBackup = shallowRef<Backup | null>(null)
const busy = ref(false)
const bookmarkCount = computed(() => pendingBackup.value?.data?.reduce((count, category) =>
  count + category.groupList.reduce((total, group) => total + group.siteList.length, 0), 0))

async function restore() {
  const backup = pendingBackup.value
  if (!backup || busy.value)
    return
  busy.value = true
  try {
    await siteStore.restoreSavedState(backup.data ?? undefined, backup.settings)
    status.value = t('已恢复备份。', 'Backup restored.')
  }
  catch {
    status.value = t('浏览器未能保存恢复的书签和偏好设置。', 'Your browser could not save the restored bookmarks and preferences.')
  }
  finally {
    busy.value = false
    pendingBackup.value = null
  }
}

async function exportFile() {
  let json: string
  try {
    json = writeBackup(await siteStore.readSavedBackup())
  }
  catch {
    status.value = t('无法读取保存的书签和设置。', 'Your saved bookmarks and preferences could not be read.')
    return
  }
  const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }))
  const link = document.createElement('a')
  link.download = `C2Tab_${new Date().toISOString().slice(0, 10)}.json`
  link.href = url
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

async function importFile() {
  const file = fileInput.value?.files?.[0]
  if (!file || !fileInput.value || busy.value || pendingBackup.value)
    return
  fileInput.value.value = ''
  status.value = ''
  busy.value = true
  try {
    pendingBackup.value = readBackup(await file.text())
  }
  catch {
    status.value = t('无法读取备份，请选择有效的 C2Tab JSON 文件。', 'Choose a valid C2Tab JSON backup.')
  }
  finally {
    busy.value = false
  }
}
</script>

<template>
  <section class="backup" :aria-label="t('同步与备份', 'Sync and backups')">
    <h2>{{ t('同步与备份', 'Sync and backups') }}</h2>
    <DriveSyncSettings />
    <div class="preference-row">
      <h3>{{ t('本地备份文件', 'Local backup file') }}</h3>
      <div class="preference-actions">
        <button type="button" @click="exportFile">
          {{ t('导出 JSON', 'Export JSON') }}
        </button>
        <button ref="importButton" type="button" :disabled="busy" @click="fileInput?.click()">
          {{ t('导入 JSON', 'Import JSON') }}
        </button>
        <input ref="fileInput" type="file" accept=".json,application/json" hidden @change="importFile">
      </div>
    </div>
    <p v-if="status" class="status" role="status">
      {{ status }}
    </p>
    <ConfirmationDialog
      :show="pendingBackup !== null"
      :title="t('恢复备份？', 'Restore backup?')"
      :confirm-label="t('恢复', 'Restore')"
      :busy="busy"
      :return-focus-to="importButton"
      @cancel="pendingBackup = null"
      @confirm="restore"
    >
      <p v-if="bookmarkCount === undefined">
        {{ t('此备份使用默认书签。恢复后，此设备将使用默认书签和备份中的偏好设置。', 'This backup uses the default bookmarks. Restoring it replaces your current bookmarks with the defaults and applies the saved preferences.') }}
      </p>
      <p v-else>
        {{ t(`此设备上的书签将替换为备份中的 ${bookmarkCount} 个书签，偏好设置也将从备份恢复。`, `This replaces the bookmarks on this device with the ones in the backup (${bookmarkCount} total) and restores the saved preferences.`) }}
      </p>
      <p v-if="settingStore.driveUsed">
        {{ t(...syncChangeNotice) }}
      </p>
    </ConfirmationDialog>
  </section>
</template>

<style scoped>
.backup { color: var(--text-c); min-width: 0; }
.status { margin: 12px 0; color: var(--text-c-1); font-size: 14px; line-height: 1.5; }
</style>
