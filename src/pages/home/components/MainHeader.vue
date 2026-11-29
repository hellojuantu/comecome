<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { NPopover } from 'naive-ui'
import { RouterLink } from 'vue-router'
import { useDriveBackupStore } from '@/stores/drive-backup'
import { useSettingStore } from '@/stores/setting'

const settingStore = useSettingStore()
const { t } = settingStore
const drive = useDriveBackupStore()
onMounted(() => {
  if (!settingStore.driveCallback)
    drive.resume()
})
const status = computed(() => {
  switch (drive.phase) {
    case 'connected': return t('已备份到 Google Drive', 'Backed up to Google Drive')
    case 'connecting': return t('正在检查备份', 'Checking backup')
    case 'saving': return t('正在备份', 'Backing up')
    case 'retry': return t('备份失败，等待重试', 'Backup failed, retry needed')
    case 'reconnect': return drive.problem === 'conflict'
      ? t('云端备份有变化', 'Cloud backup has changed')
      : t('备份已暂停', 'Backup paused')
    default: return settingStore.driveUsed ? t('备份已暂停', 'Backup paused') : ''
  }
})
</script>

<template>
  <header class="home-header">
    <RouterLink class="brand-link" to="/" aria-label="C2Tab">
      <img src="/svg/logo.svg" width="32" height="22" alt="">
    </RouterLink>
    <NPopover v-if="!settingStore.isSetting && status" trigger="click" placement="bottom-end">
      <template #trigger>
        <button type="button" class="backup-status" :aria-label="status" :title="status">
          <span v-if="drive.phase === 'connected'" i-carbon:cloud aria-hidden="true" />
          <span v-else-if="drive.phase === 'connecting' || drive.phase === 'saving'" i-carbon:cloud-upload aria-hidden="true" />
          <span v-else i-carbon:cloud-offline aria-hidden="true" />
          <span v-if="drive.phase === 'connected'" class="backup-check" i-carbon:checkmark aria-hidden="true" />
        </button>
      </template>
      <div>{{ status }}</div>
      <small v-if="drive.phase === 'connected' && drive.lastSaved">
        {{ drive.lastSaved.toLocaleTimeString(settingStore.locale, { hour: '2-digit', minute: '2-digit' }) }}
      </small>
      <RouterLink v-if="['retry', 'reconnect', 'disconnected'].includes(drive.phase)" to="/setting">
        {{ t('查看备份设置', 'Open backup settings') }}
      </RouterLink>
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
.home-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: min(100%, 1050px);
  margin: 0 auto 20px;
}

.brand-link { margin-inline-end: auto; }

.backup-status {
  position: relative;
  margin-inline-end: 6px;
  color: var(--text-c-1);
  font-size: 18px;
}

.backup-check {
  position: absolute;
  font-size: 10px;
  inset-inline-end: 7px;
  bottom: 8px;
  background-color: currentColor;
}

.brand-link,
.backup-status,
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

.backup-status:hover,
.backup-status:focus-visible,
.brand-link:hover,
.brand-link:focus-visible,
.settings-link:hover,
.settings-link:focus-visible {
  background: var(--site-hover-c);
}
</style>
