<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useMessage } from 'naive-ui'
import { useRoute, useRouter } from 'vue-router'
import { driveProblems } from '../drive-messages'
import { useSettingStore } from '@/stores/setting'
import { useDriveBackupStore } from '@/stores/drive-backup'
import { driveConfigured, offlineDrive } from '@/utils/google-drive'

const settings = useSettingStore()
const { t } = settings
const drive = useDriveBackupStore()
const message = useMessage()
const router = useRouter()
const route = useRoute()

onMounted(async () => {
  const result = settings.driveCallback
  if (!offlineDrive || !result)
    return
  const query = { ...route.query }
  delete query.drive
  await router.replace({ query })
  if (result === 'connected')
    await drive.connect('callback')
  else
    message.error(t(...driveProblems[result === 'denied' ? 'auth' : 'network']))
})

const connectLabel = computed(() => {
  if (drive.phase === 'connecting')
    return t('正在连接…', 'Connecting…')
  if (drive.phase === 'reconnect')
    return t('重新连接 Google Drive', 'Reconnect Google Drive')
  if (settings.driveUsed)
    return t('继续 Google Drive 同步', 'Resume Google Drive sync')
  return t('连接 Google Drive', 'Connect Google Drive')
})

const syncStatus = computed(() => {
  if (drive.phase !== 'connected')
    return undefined
  if (drive.lastSaved)
    return `${t('已同步', 'Synced')} · ${drive.lastSaved.toLocaleTimeString(settings.locale, { hour: '2-digit', minute: '2-digit' })}`
  return t('已与 Google Drive 同步。', 'Up to date')
})
</script>

<template>
  <div class="preference-row">
    <h3>
      {{ t('Google Drive 同步', 'Google Drive sync') }}
    </h3>
    <div class="preference-actions">
      <button v-if="!driveConfigured" type="button" disabled :title="t(...driveProblems.config)">
        {{ t('Google Drive 未配置', 'Google Drive unavailable') }}
      </button>
      <button
        v-else-if="drive.phase === 'disconnected' || drive.phase === 'connecting' || drive.phase === 'reconnect'"
        type="button" :disabled="drive.phase === 'connecting'" @click="drive.connect()"
      >
        {{ connectLabel }}
      </button>
      <button v-else-if="drive.phase === 'retry'" type="button" @click="drive.retry">
        {{ t('重试同步', 'Retry sync') }}
      </button>
      <button
        v-if="drive.phase === 'connected' || drive.phase === 'saving' || drive.phase === 'retry' || (drive.phase === 'reconnect' && settings.driveUsed)"
        type="button" :disabled="drive.phase === 'saving'" :title="syncStatus" @click="drive.disconnect"
      >
        {{ drive.phase === 'saving' ? t('正在同步…', 'Syncing…') : t('断开 Google Drive', 'Disconnect Google Drive') }}
      </button>
    </div>
  </div>
  <p v-if="drive.problem" role="status" class="drive-problem">
    {{ t(...driveProblems[drive.problem]) }}
  </p>
</template>

<style scoped>
.drive-problem { color: var(--text-c-1); font-size: .875rem; }
</style>
