<script setup lang="ts">
import { useDriveBackupStore } from '@/stores/drive-backup'
import { useSettingStore } from '@/stores/setting'
import { confirmUserAction } from '@/utils/confirm-user-action'

const drive = useDriveBackupStore()
const { t } = useSettingStore()

function disconnect() {
  const prompt = t('断开此浏览器的 Google Drive 同步？本机书签和云端文件都会保留。', 'Disconnect Google Drive sync in this browser? Your local bookmarks and the file in Drive will be kept.')
  if (confirmUserAction(prompt))
    return drive.disconnect()
}
</script>

<template>
  <button type="button" @click="disconnect">
    {{ t('断开', 'Disconnect') }}
  </button>
</template>
