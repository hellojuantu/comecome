<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useMessage } from 'naive-ui'
import { useRoute, useRouter } from 'vue-router'
import { driveProblems, lastCloudUpdateLabel } from '../drive-messages'
import ConfirmationDialog from './ConfirmationDialog.vue'
import PreferenceActionRow from './PreferenceActionRow.vue'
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
  const callbackPath = route.fullPath
  if (result === 'connected') {
    const destination = await drive.connect('callback')
    if (destination === 'home' && route.fullPath === callbackPath)
      await router.replace({ name: 'home' })
  }
  else {
    message.error(t(...driveProblems[result === 'denied' ? 'auth' : 'network']))
  }
})

const confirmingDisconnect = ref(false)
const disconnecting = ref(false)
const busyLabel = computed(() => {
  if (disconnecting.value)
    return t('正在断开…', 'Disconnecting…')
  if (drive.phase === 'connecting')
    return settings.driveUsed ? t('正在检查…', 'Checking…') : t('正在连接…', 'Connecting…')
  if (drive.phase === 'saving')
    return t('正在同步…', 'Syncing…')
  return undefined
})

function confirmDisconnect(event: MouseEvent) {
  if (event.currentTarget instanceof HTMLButtonElement)
    event.currentTarget.focus()
  confirmingDisconnect.value = true
}

async function disconnect() {
  if (disconnecting.value)
    return
  disconnecting.value = true
  try {
    await drive.disconnect()
  }
  finally {
    disconnecting.value = false
    confirmingDisconnect.value = false
  }
}

const syncStatus = computed(() => {
  if (drive.problem)
    return t(...driveProblems[drive.problem])
  if (drive.phase !== 'connected')
    return undefined
  if (drive.lastSaved)
    return `${t(...lastCloudUpdateLabel)} · ${drive.lastSaved.toLocaleString(settings.locale, { dateStyle: 'short', timeStyle: 'short' })}`
  return t('已与 Google Drive 同步。', 'Up to date')
})
</script>

<template>
  <PreferenceActionRow :label="t('Google Drive 同步', 'Google Drive sync')" aria-live="polite">
    <button v-if="settings.driveUsed" type="button" :disabled="!!busyLabel" :title="syncStatus" @click="confirmDisconnect">
      {{ busyLabel ?? t('断开', 'Disconnect') }}
    </button>
    <button v-else-if="!driveConfigured" type="button" disabled :title="t(...driveProblems.config)">
      {{ t('未配置', 'Unavailable') }}
    </button>
    <button v-else type="button" :disabled="!!busyLabel" :title="syncStatus" @click="drive.connect()">
      {{ busyLabel ?? t('连接', 'Connect') }}
    </button>
  </PreferenceActionRow>
  <ConfirmationDialog
    :show="confirmingDisconnect"
    :title="t('断开 Google Drive 同步？', 'Disconnect Google Drive sync?')"
    :confirm-label="t('断开', 'Disconnect')"
    :busy="disconnecting"
    @cancel="confirmingDisconnect = false"
    @confirm="disconnect"
  >
    <p>{{ t('此浏览器将停止同步。本机书签和云端文件都会保留。', 'This browser will stop syncing. Your local bookmarks and the file in Drive will be kept.') }}</p>
  </ConfirmationDialog>
</template>
