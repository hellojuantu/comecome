<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { readBackup, writeBackup } from '@/domain/backup'
import type { Backup } from '@/domain/backup'
import { useSettingStore } from '@/stores/setting'
import { CloudBackupError, loadCloudBackup, saveCloudBackup } from '@/utils/cloud-backup'
import type { CloudErrorCode } from '@/utils/cloud-backup'
import { useSiteStore } from '@/stores/site'
import { confirmUserAction } from '@/utils/confirm-user-action'
import { useDriveBackupStore } from '@/stores/drive-backup'
import { driveConfigured, preloadDriveAuthorization } from '@/utils/google-drive'

const settingStore = useSettingStore()
const siteStore = useSiteStore()
const { t } = settingStore
const drive = useDriveBackupStore()
const driveError = computed(() => {
  switch (drive.problem) {
    case 'auth': return t('请重新授权 Google Drive。', 'Authorize Google Drive again to resume backups.')
    case 'config': return t('此版本尚未配置 Google Drive。', 'Google Drive is not configured for this site.')
    case 'network': return t('无法连接 Google Drive。', 'Could not reach Google Drive.')
    case 'conflict': return t('云端备份已更改，请重新连接后检查。', 'The Drive backup changed. Reconnect to review it.')
    case 'invalid': return t('云端文件不是有效的 C2Tab 备份。', 'The Drive file is not a valid C2Tab backup.')
    case 'storage': return t('无法读取或保存本机数据。', 'Could not read or save your local data.')
    default: return ''
  }
})
onMounted(() => {
  if (driveConfigured)
    preloadDriveAuthorization().catch(() => {}) // The connect button can retry.
})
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
  return active && confirmUserAction(prompt)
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
  <section class="backup" aria-labelledby="backup-title">
    <h3 id="backup-title">
      {{ t('数据备份', 'Backups') }}
    </h3>
    <div class="backup-row">
      <div>
        <h4>Google Drive</h4>
        <p v-if="!driveConfigured" class="drive-note">
          {{ t('此版本尚未配置 Google Drive 备份。', 'Google Drive backup is not configured for this site.') }}
        </p>
        <p v-else-if="drive.phase === 'disconnected'" class="drive-note">
          {{ t('连接后，此标签页会自动备份已保存的书签和设置。', 'Connect to back up saved bookmarks and preferences while this tab is open.') }}
        </p>
        <p v-else class="drive-note" role="status">
          <template v-if="drive.phase === 'connecting'">
            {{ t('正在连接…', 'Connecting…') }}
          </template>
          <template v-else-if="drive.phase === 'saving'">
            {{ t('正在备份…', 'Backing up…') }}
          </template>
          <template v-else-if="driveError">
            {{ driveError }}
          </template>
          <template v-else-if="drive.lastSaved">
            {{ t('已备份', 'Backed up') }} · {{ drive.lastSaved.toLocaleTimeString(settingStore.locale, { hour: '2-digit', minute: '2-digit' }) }}
          </template>
          <template v-else>
            {{ t('已连接，备份为最新。', 'Connected. Your backup is up to date.') }}
          </template>
        </p>
      </div>
      <div v-if="driveConfigured" class="backup-actions">
        <button
          v-if="drive.phase === 'disconnected' || drive.phase === 'connecting' || drive.phase === 'reconnect'"
          type="button" :disabled="drive.phase === 'connecting'" @click="drive.connect(confirmRestore)"
        >
          {{ drive.phase === 'reconnect' ? t('重新连接 Google Drive', 'Reconnect Google Drive') : t('连接 Google Drive', 'Connect Google Drive') }}
        </button>
        <template v-else>
          <button v-if="drive.phase === 'retry'" type="button" @click="drive.retry">
            {{ t('重试备份', 'Retry backup') }}
          </button>
          <button type="button" :disabled="drive.phase === 'saving'" @click="drive.disconnect">
            {{ t('断开 Google Drive', 'Disconnect Google Drive') }}
          </button>
        </template>
      </div>
    </div>
    <div class="backup-row">
      <h4>{{ t('本地备份文件', 'Local backup file') }}</h4>
      <div class="backup-actions">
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
      <div class="backup-actions">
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
h3 { font-size: 17px; font-weight: 600; margin: 0 0 14px; }
.backup-row { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: .65rem 1.25rem; padding: .8rem 0; border-bottom: 1px solid var(--control-border-c); }
h4 { margin: 0; font-size: .9375rem; font-weight: 550; }
.backup-row:first-of-type .backup-actions button:first-child:not(:disabled) { background: var(--text-c); color: var(--main-bg-c); }
.drive-note { color: var(--text-c-1); font-size: 14px; margin: 6px 0; }
.backup-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
button, input { font: inherit; font-size: 14px; color: inherit; }
button { border: 1px solid var(--control-border-c); border-radius: 7px; background: transparent; padding: 7px 12px; cursor: pointer; }
button:hover:enabled { background: var(--control-hover-c); }
button:disabled { opacity: .5; cursor: default; }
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
