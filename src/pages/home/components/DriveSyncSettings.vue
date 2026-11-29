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
    return t('重新连接', 'Reconnect')
  if (settings.driveUsed)
    return t('继续同步', 'Resume sync')
  return t('连接', 'Connect')
})

const problemTitle = computed(() => drive.problem && t(...driveProblems[drive.problem]))

const syncStatus = computed(() => {
  if (drive.phase !== 'connected')
    return undefined
  if (drive.lastSaved)
    return `${t('已同步', 'Synced')} · ${drive.lastSaved.toLocaleTimeString(settings.locale, { hour: '2-digit', minute: '2-digit' })}`
  return t('已与 Google Drive 同步。', 'Up to date')
})
</script>

<template>
  <div class="preference-row" role="group" aria-labelledby="drive-sync-label">
    <h3 id="drive-sync-label">
      {{ t('Google Drive 同步', 'Google Drive sync') }}
    </h3>
    <div class="preference-actions">
      <button v-if="!driveConfigured" type="button" disabled :title="t(...driveProblems.config)">
        {{ t('未配置', 'Unavailable') }}
      </button>
      <button
        v-else-if="drive.phase === 'disconnected' || drive.phase === 'connecting' || drive.phase === 'reconnect'"
        type="button" :disabled="drive.phase === 'connecting'" :title="problemTitle" @click="drive.connect()"
      >
        {{ connectLabel }}
      </button>
      <button v-else-if="drive.phase === 'retry'" type="button" :title="problemTitle" @click="drive.retry">
        {{ t('重试同步', 'Retry sync') }}
      </button>
      <button
        v-if="drive.phase === 'connected' || drive.phase === 'saving' || drive.phase === 'retry' || (drive.phase === 'reconnect' && settings.driveUsed)"
        type="button" class="disconnect" :disabled="drive.phase === 'saving'" :title="syncStatus" @click="drive.disconnect"
      >
        {{ drive.phase === 'saving' ? t('正在同步…', 'Syncing…') : t('断开', 'Disconnect') }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.preference-actions { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; }
.preference-actions .disconnect:not(:only-child) { background-color: transparent; color: var(--text-c-1); }
.preference-actions .disconnect:not(:only-child):is(:hover, :focus-visible) { color: var(--text-c); }
@container (max-width: 21rem) {
  .preference-row[role="group"] { grid-template-columns: minmax(0, 1fr) auto; gap: 8px; }
}
</style>
