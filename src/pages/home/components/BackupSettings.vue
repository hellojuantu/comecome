<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import { syncChangeNotice } from '../drive-messages'
import DriveSyncSettings from './DriveSyncSettings.vue'
import { readBackup } from '@/domain/backup'
import type { Backup } from '@/domain/backup'
import { useSettingStore } from '@/stores/setting'
import { useSiteStore } from '@/stores/site'
import { confirmUserAction } from '@/utils/confirm-user-action'

const settingStore = useSettingStore()
const siteStore = useSiteStore()
const { t } = settingStore
const fileInput = ref<HTMLInputElement | null>(null)
const status = ref('')
let active = true
onBeforeUnmount(() => {
  active = false
})

function confirmRestore(backup: Backup) {
  const count = backup.data?.reduce((n, category) =>
    n + category.groupList.reduce((m, group) => m + group.siteList.length, 0), 0)
  const prompt = count === undefined
    ? t('备份中没有自定义目录。要删除此设备的自定义目录，并用备份恢复目录来源和偏好设置吗？',
      'This backup has no custom catalog. Delete the custom catalog on this device and restore the backup’s catalog source and preferences?')
    : t(`要用备份中的 ${count} 个书签替换此设备的自定义目录吗？目录来源和偏好设置也会从备份恢复。`,
        `Replace the custom catalog on this device with the bookmarks in this backup (${count} total)? This also restores the catalog source and preferences from the backup.`)
  const message = settingStore.driveUsed ? `${prompt} ${t(...syncChangeNotice)}` : prompt
  return active && confirmUserAction(message)
}

async function restore(backup: Backup) {
  if (!confirmRestore(backup))
    return
  try {
    await siteStore.restoreSavedState(backup.data ?? undefined, backup.settings)
    status.value = t('已恢复备份。', 'Backup restored.')
  }
  catch {
    status.value = t('浏览器未能保存恢复的书签和偏好设置。', 'Your browser could not save the restored bookmarks and preferences.')
  }
}

async function exportFile() {
  let json: string
  try {
    json = JSON.stringify(await siteStore.readSavedBackup())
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
  if (!file || !fileInput.value)
    return
  fileInput.value.value = ''
  status.value = ''
  try {
    await restore(readBackup(await file.text()))
  }
  catch {
    status.value = t('无法读取备份，请选择有效的 C2Tab JSON 文件。', 'Choose a valid C2Tab JSON backup.')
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
        <button type="button" @click="fileInput?.click()">
          {{ t('导入 JSON', 'Import JSON') }}
        </button>
        <input ref="fileInput" type="file" accept=".json,application/json" hidden @change="importFile">
      </div>
    </div>
    <p v-if="status" class="status" role="status">
      {{ status }}
    </p>
  </section>
</template>

<style scoped>
.backup { color: var(--text-c); min-width: 0; }
.status { margin: 12px 0; color: var(--text-c-1); font-size: 14px; line-height: 1.5; }
</style>
