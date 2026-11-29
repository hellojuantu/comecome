<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { NPopover } from 'naive-ui'
import { RouterLink } from 'vue-router'
import { useDriveBackupStore } from '@/stores/drive-backup'
import { useSettingStore } from '@/stores/setting'

const settingStore = useSettingStore()
const { t } = settingStore
const drive = useDriveBackupStore()
const showDetails = ref(false)
const statusButton = ref<HTMLButtonElement>()
onMounted(() => {
  if (!settingStore.driveCallback)
    drive.resume()
})
const status = computed(() => {
  switch (drive.phase) {
    case 'connected': return t('已备份', 'Backed up')
    case 'connecting': return t('正在检查备份', 'Checking backup')
    case 'saving': return t('正在备份', 'Backing up')
    case 'retry': return t('备份失败', 'Backup failed')
    case 'reconnect': return drive.problem === 'conflict'
      ? t('备份有变化', 'Backup changed')
      : t('备份已暂停', 'Backup paused')
    default: return settingStore.driveUsed ? t('备份已暂停', 'Backup paused') : ''
  }
})
function closeDetails() {
  showDetails.value = false
  statusButton.value?.focus()
}
const needsAuthorization = computed(() => drive.problem === 'auth' || drive.phase === 'disconnected')
</script>

<template>
  <header class="page-header">
    <RouterLink class="brand-link" to="/" aria-label="C2Tab">
      <img src="/svg/logo.svg" width="32" height="22" alt="">
    </RouterLink>
    <NPopover v-if="!settingStore.isSetting && status" v-model:show="showDetails" :to="false" trigger="click" placement="bottom-end">
      <template #trigger>
        <button ref="statusButton" type="button" class="backup-status" :aria-label="status" :aria-expanded="showDetails" @keydown.esc="showDetails = false">
          <svg v-if="drive.phase === 'connected'" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M6.5 19a5 5 0 0 1-.6-10 7 7 0 0 1 13.4 1.7A4.2 4.2 0 0 1 18 19Z" />
            <path d="m9 12.5 2.1 2.1 4.2-4.2" />
          </svg>
          <span v-else-if="drive.phase === 'connecting' || drive.phase === 'saving'" i-carbon:cloud-upload aria-hidden="true" />
          <span v-else i-carbon:cloud-offline aria-hidden="true" />
          <template v-if="drive.phase === 'retry' || drive.phase === 'reconnect' || drive.phase === 'disconnected'">
            {{ status }}
          </template>
        </button>
      </template>
      <div class="backup-detail" role="group" aria-label="Google Drive" @keydown.esc="closeDetails">
        <strong>Google Drive</strong>
        <div v-if="drive.lastSaved">
          {{ t('上次备份', 'Last backup') }}
          <time :datetime="drive.lastSaved.toISOString()">
            {{ drive.lastSaved.toLocaleString(settingStore.locale, { dateStyle: 'medium', timeStyle: 'short' }) }}
          </time>
        </div>
        <span v-else-if="drive.phase === 'connected'">{{ t('云端备份已是最新。', 'Your backup is up to date.') }}</span>
        <button v-if="needsAuthorization" type="button" @click="drive.connect()">
          {{ t('重新连接 Google Drive', 'Reconnect Google Drive') }}
        </button>
        <button v-else-if="drive.phase === 'retry'" type="button" @click="drive.retry">
          {{ t('重试备份', 'Retry backup') }}
        </button>
        <button v-else-if="drive.phase === 'reconnect' && drive.problem === 'network'" type="button" @click="drive.connect()">
          {{ t('重试连接', 'Retry connection') }}
        </button>
        <RouterLink v-else-if="drive.phase === 'reconnect'" to="/setting" @click="showDetails = false">
          {{ drive.problem === 'conflict' ? t('检查云端备份', 'Review cloud backup') : t('查看备份设置', 'Open backup settings') }}
        </RouterLink>
      </div>
    </NPopover>
    <RouterLink
      class="settings-link"
      :to="settingStore.isSetting ? '/' : '/setting'"
      :aria-label="settingStore.isSetting ? t('返回首页', 'Back to home') : t('设置', 'Settings')"
    >
      <span v-if="settingStore.isSetting" i-carbon:home aria-hidden="true" />
      <span v-else i-carbon:settings-adjust aria-hidden="true" />
    </RouterLink>
  </header>
</template>

<style scoped>
.backup-status {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 38px;
  min-width: 38px;
  justify-content: center;
  margin-inline-end: 12px;
  padding: 0 4px;
  border: 0;
  color: var(--text-c-1);
  background: transparent;
  font: inherit;
  font-size: 13px;
  cursor: pointer;
}
.backup-status span { font-size: 17px; }
.backup-status:hover { color: var(--text-c); }
.backup-detail { display: grid; gap: 4px; }
.backup-detail > button, .backup-detail > a {
  justify-self: start;
  padding: 4px 0;
  color: inherit;
  background: transparent;
  font: inherit;
  text-align: start;
  text-decoration: underline;
  text-underline-offset: .2em;
  cursor: pointer;
}
.settings-link {
  display: grid;
  width: 38px;
  height: 38px;
  place-items: center;
  border-radius: 9px;
}

.settings-link {
  border: 1px solid color-mix(in srgb, var(--text-c) 14%, transparent);
  color: var(--text-c);
  font-size: 18px;
}

.brand-link:hover,
.brand-link:focus-visible,
.settings-link:hover,
.settings-link:focus-visible {
  background: var(--site-hover-c);
}
</style>
