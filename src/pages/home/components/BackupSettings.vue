<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref } from 'vue'
import DriveSyncSettings from './DriveSyncSettings.vue'
import { readBackup, writeBackup } from '@/domain/backup'
import type { Backup } from '@/domain/backup'
import { useSettingStore } from '@/stores/setting'
import { CloudBackupError, loadCloudBackup, saveCloudBackup } from '@/utils/cloud-backup'
import type { CloudErrorCode } from '@/utils/cloud-backup'
import { useSiteStore } from '@/stores/site'
import { confirmUserAction } from '@/utils/confirm-user-action'

const settingStore = useSettingStore()
const siteStore = useSiteStore()
const { t } = settingStore
const fileInput = ref<HTMLInputElement | null>(null)
const connection = reactive({ url: '', username: '', password: '', passphrase: '' })
const pending = ref(false)
const status = ref('')
let active = true
onBeforeUnmount(() => {
  active = false
})

async function snapshot() {
  try {
    const { catalog, settings } = await siteStore.readSavedState()
    return writeBackup(catalog, settings)
  }
  catch {
    status.value = t('无法读取保存的书签和设置。', 'Your saved bookmarks and preferences could not be read.')
  }
}

function confirmRestore(backup: Backup) {
  const count = backup.data?.reduce((n, category) =>
    n + category.groupList.reduce((m, group) => m + group.siteList.length, 0), 0)
  const prompt = count === undefined
    ? t('备份中没有自定义目录。删除此设备上的自定义目录，并恢复备份中的目录来源和偏好设置？',
      'This backup has no custom catalog. Delete the custom catalog on this device and restore the catalog source and preferences from the backup?')
    : t(`恢复备份会替换此设备上的自定义目录。要恢复其中的 ${count} 个书签、目录来源和偏好设置吗？`,
        `Restoring this backup replaces the custom catalog on this device. Restore its bookmarks (${count} total), catalog source, and preferences?`)
  const syncNotice = settingStore.driveUsed
    ? t(' 下次同步时，其他设备也会收到这些更改。', ' Other devices will receive these changes when they sync.')
    : ''
  return active && confirmUserAction(prompt + syncNotice)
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
  const json = await snapshot()
  if (json === undefined)
    return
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

const errors: Record<CloudErrorCode, [string, string]> = {
  address: ['请输入完整的 HTTPS WebDAV 文件地址。', 'Enter the full HTTPS URL of a WebDAV file.'],
  crypto: ['请使用 HTTPS 或本机地址打开 C2Tab 以启用加密。', 'Open C2Tab over HTTPS or localhost to enable encryption.'],
  network: ['连接失败，请检查文件目录、网络和 WebDAV 跨域设置。', 'Check the folder, connection and WebDAV cross-origin settings.'],
  auth: ['WebDAV 拒绝访问，请检查账号和应用密码。', 'WebDAV denied access. Check the account and app password.'],
  missing: ['未找到云端文件或其父目录。', 'The backup file or its parent folder was not found.'],
  conflict: ['云端文件已更改，请重新读取后再保存。', 'The remote file changed. Load it before saving again.'],
  etag: ['覆盖已有备份需要 WebDAV 返回并公开仅含 ASCII 字符的强 ETag。', 'The WebDAV service must expose an ASCII-only strong ETag to replace an existing backup.'],
  decrypt: ['无法解密，请检查文件地址和加密口令。', 'Unable to decrypt. Check the file URL and the encryption passphrase.'],
}

const canTransfer = computed(() => !pending.value && !!connection.url.trim() && !!connection.passphrase)
async function transfer(action: 'save' | 'load') {
  if (!canTransfer.value)
    return
  pending.value = true
  status.value = action === 'save' ? t('正在保存…', 'Saving…') : t('正在读取…', 'Loading…')
  try {
    const credentials = { ...connection, url: connection.url.trim() }
    if (action === 'save') {
      const json = await snapshot()
      if (json === undefined)
        return
      const saved = await saveCloudBackup(credentials, json, () =>
        active && confirmUserAction(t('替换该地址的云端备份？', 'Replace the backup at this address?')))
      status.value = saved ? t('已保存加密备份。', 'Encrypted backup saved.') : ''
    }
    else {
      const json = await loadCloudBackup(credentials)
      status.value = ''
      await restore(readBackup(json))
    }
  }
  catch (error) {
    status.value = error instanceof CloudBackupError
      ? t(...errors[error.code])
      : t('无法读取此 C2Tab 备份。', 'Unable to read this C2Tab backup.')
  }
  finally {
    pending.value = false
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
    <details v-if="settingStore.showLegacyWebDav">
      <summary>{{ t('加密云备份 · WebDAV', 'Encrypted cloud backup · WebDAV') }}</summary>
      <p>{{ t('在浏览器中加密。恢复时使用同一文件地址和口令。', 'Encrypted in your browser. Use the same URL and passphrase to restore.') }}</p>
      <fieldset :disabled="pending" class="cloud-fields">
        <label class="wide">
          {{ t('WebDAV 文件地址', 'WebDAV file URL') }}
          <input v-model="connection.url" type="url" autocomplete="off" placeholder="https://dav.example.com/c2tab.bin">
        </label>
        <label>
          {{ t('账号（可选）', 'Account (optional)') }}
          <input v-model="connection.username" type="text" autocomplete="off" spellcheck="false">
        </label>
        <label>
          {{ t('WebDAV 应用密码', 'WebDAV app password') }}
          <input v-model="connection.password" type="password" autocomplete="off">
        </label>
        <label class="wide">
          {{ t('加密口令', 'Encryption passphrase') }}
          <input v-model="connection.passphrase" type="password" autocomplete="off">
        </label>
      </fieldset>
      <div class="preference-actions">
        <button type="button" :disabled="!canTransfer" @click="transfer('save')">
          {{ t('保存到云端', 'Save to cloud') }}
        </button>
        <button type="button" :disabled="!canTransfer" @click="transfer('load')">
          {{ t('从云端恢复', 'Load from cloud') }}
        </button>
      </div>
    </details>
    <p v-if="status" class="status" role="status">
      {{ status }}
    </p>
  </section>
</template>

<style scoped>
.backup { color: var(--text-c); min-width: 0; }
details { max-width: 40rem; margin-top: 16px; font-size: 14px; }
summary { cursor: pointer; width: fit-content; }
details p, .status { margin: 12px 0; color: var(--text-c-1); font-size: 14px; line-height: 1.5; }
.cloud-fields { margin: 14px 0; padding: 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px 14px; }
.cloud-fields label { display: grid; gap: 5px; }
.cloud-fields .wide { grid-column: 1 / -1; }
input { min-width: 0; padding: 8px 10px; border: 1px solid var(--control-border-c); border-radius: 7px; background: var(--main-bg-c); font-size: 1rem; }
input:focus { border-color: var(--text-c); }
@media (max-width: 520px) { .cloud-fields { grid-template-columns: 1fr; } }
</style>
