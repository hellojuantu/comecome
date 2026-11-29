<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useMessage } from 'naive-ui'
import { useRoute, useRouter } from 'vue-router'
import { isPreferenceField, preferenceFields } from '../preference-fields'
import { useSettingStore } from '@/stores/setting'
import { useDriveBackupStore } from '@/stores/drive-backup'
import type { DriveProblem } from '@/stores/drive-backup'
import { driveConfigured, offlineDrive } from '@/utils/google-drive'

const settings = useSettingStore()
const { t } = settings
const drive = useDriveBackupStore()
const message = useMessage()
const router = useRouter()
const route = useRoute()
const problems: Record<Exclude<DriveProblem, 'conflict'>, [string, string]> = {
  auth: ['未获得 Google Drive 授权。', 'Google Drive authorization is required.'],
  busy: ['云端文件仍在更新，请重试同步。', 'The Drive file is still changing. Retry sync.'],
  config: ['此版本尚未配置 Google Drive。', 'Google Drive is not configured for this site.'],
  network: ['无法连接 Google Drive。', 'Could not reach Google Drive.'],
  invalid: ['云端文件不是有效的 C2Tab 同步文件。', 'The Drive file is not a valid C2Tab sync file.'],
  storage: ['无法读取或保存本机数据。', 'Could not read or save your local data.'],
}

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
    message.error(t(...problems[result === 'denied' ? 'auth' : 'network']))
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

type Conflict = (typeof drive.conflicts)[number]
type Side = 'local' | 'cloud'
const sides = ['local', 'cloud'] as const
const choices = ref<Record<string, Side>>({})
const applying = ref(false)
const conflictsHeading = ref<HTMLHeadingElement>()
const reviewing = computed(() => drive.conflicts.length > 0 && (drive.problem === 'conflict' || drive.phase === 'saving'))
const canApply = computed(() => drive.conflicts.length > 0 && drive.conflicts.every(item => choices.value[item.key]))

async function applyChoices() {
  if (!canApply.value || applying.value)
    return
  applying.value = true
  try {
    await drive.resolveConflicts({ ...choices.value })
  }
  finally {
    applying.value = false
  }
}

watch(() => drive.conflicts, () => {
  choices.value = {}
})

watch(() => route.hash === '#drive-conflicts' && !!drive.conflicts.length, async (show) => {
  if (show) {
    await nextTick()
    conflictsHeading.value?.focus()
  }
}, { immediate: true })

const fieldTitles = {
  'name': ['名称', 'Name'],
  'enName': ['英文名称', 'English name'],
  'url': ['网址', 'URL'],
  'tags': ['标签', 'Tags'],
  'favicon': ['图标', 'Icon'],
  'bgColor': ['背景颜色', 'Background color'],
  'parent': ['位置', 'Location'],
  'existence': ['保留或删除', 'Keep or delete'],
  'order': ['排序', 'Order'],
  'file-missing': ['Drive 同步文件已删除', 'Drive sync file deleted'],
  'file-replaced': ['Drive 同步文件已更换', 'Drive sync file replaced'],
} satisfies Record<Exclude<Conflict['field'], keyof typeof preferenceFields>, [string, string]>

function conflictTitle({ field, label }: Conflict) {
  if (isPreferenceField(field))
    return t(...preferenceFields[field].title)
  const title = t(...fieldTitles[field])
  if (!label || field === 'file-missing' || field === 'file-replaced')
    return title
  return `${label} · ${title}`
}

function sideValue(conflict: Conflict, side: Side) {
  const value = conflict[side]
  if (conflict.field === 'file-missing') {
    return side === 'local'
      ? t('用本机数据重新创建同步文件', 'Recreate the sync file from this device')
      : t('保留本机数据并断开同步', 'Disconnect sync and keep the data on this device')
  }
  if (conflict.field === 'file-replaced') {
    return side === 'local'
      ? t('用本机版本更新 Drive 文件', 'Update the Drive file with this device’s version')
      : t('采用 Drive 文件中的书签和偏好设置', 'Use the bookmarks and preferences in the Drive file')
  }
  if (isPreferenceField(conflict.field)) {
    const chosen = preferenceFields[conflict.field].options.find(item => item.value === value)
    if (chosen)
      return t(chosen.zh, chosen.en)
  }
  if (value === null)
    return conflict.field === 'existence' ? t('已删除', 'Deleted') : t('未设置', 'Not set')
  return value
}
</script>

<template>
  <div class="preference-row">
    <h3>{{ t('Google Drive 同步', 'Google Drive sync') }}</h3>
    <div class="preference-actions">
      <button v-if="!driveConfigured" type="button" disabled :title="t(...problems.config)">
        {{ t('Google Drive 未配置', 'Google Drive unavailable') }}
      </button>
      <button
        v-else-if="drive.phase === 'disconnected' || drive.phase === 'connecting' || (drive.phase === 'reconnect' && drive.problem !== 'conflict')"
        type="button" :disabled="drive.phase === 'connecting'" @click="drive.connect()"
      >
        {{ connectLabel }}
      </button>
      <button v-else-if="drive.phase === 'retry'" type="button" @click="drive.retry">
        {{ t('重试同步', 'Retry sync') }}
      </button>
      <button
        v-if="drive.phase === 'connected' || drive.phase === 'saving' || drive.phase === 'retry' || (drive.phase === 'reconnect' && (settings.driveUsed || drive.conflicts.length))"
        type="button" :disabled="drive.phase === 'saving'" :title="syncStatus" @click="drive.disconnect"
      >
        {{ drive.phase === 'saving' ? t('正在同步…', 'Syncing…') : t('断开 Google Drive', 'Disconnect Google Drive') }}
      </button>
    </div>
  </div>
  <p v-if="drive.problem && drive.problem !== 'conflict'" role="status" class="drive-problem">
    {{ t(...problems[drive.problem]) }}
  </p>
  <section v-if="reviewing" id="drive-conflicts" class="conflicts" aria-labelledby="drive-conflicts-title">
    <h3 id="drive-conflicts-title" ref="conflictsHeading" tabindex="-1">
      {{ t('处理同步冲突', 'Resolve sync conflicts') }}
    </h3>
    <p>{{ t('为每一项选择要保留的版本。', 'Choose which version to keep for each item.') }}</p>
    <form @submit.prevent="applyChoices">
      <fieldset v-for="conflict in drive.conflicts" :key="conflict.key" :disabled="applying">
        <legend>{{ conflictTitle(conflict) }}</legend>
        <div v-for="side in sides" :key="side">
          <label>
            <input v-model="choices[conflict.key]" type="radio" :name="conflict.key" :value="side">
            <span>
              <strong>{{ side === 'local' ? t('本机', 'This device') : 'Google Drive' }}</strong>
              <span class="value">{{ sideValue(conflict, side) }}</span>
            </span>
          </label>
          <details v-if="conflict.field === 'file-replaced'">
            <summary>{{ side === 'local' ? t('查看本机版本', 'View this device’s version') : t('查看 Drive 版本', 'View the Drive version') }}</summary>
            <pre tabindex="0">{{ conflict[side] }}</pre>
          </details>
        </div>
      </fieldset>
      <button type="submit" :disabled="!canApply || drive.phase === 'saving'">
        {{ t('应用选择', 'Apply choices') }}
      </button>
    </form>
  </section>
</template>

<style scoped>
.drive-problem { color: var(--text-c-1); font-size: .875rem; }
.conflicts { margin: 12px 0 20px; font-size: .875rem; overflow-wrap: anywhere; }
.conflicts h3, legend { font-weight: 600; }
.conflicts p { margin: 4px 0 8px; color: var(--text-c-1); }
fieldset { min-width: 0; margin: 12px 0; padding: 4px 0; border: 0; }
legend { margin: 0; padding: 0; }
label { display: flex; align-items: flex-start; gap: 8px; min-height: 44px; padding: 5px 0; cursor: pointer; }
details { margin: 0 0 8px 24px; }
summary { cursor: pointer; }
pre { margin: 6px 0; white-space: pre-wrap; max-height: 18rem; overflow: auto; }
input { flex: none; margin-block-start: .3em; }
strong { font-weight: 500; }
.value { display: block; white-space: pre-wrap; color: var(--text-c-1); }
</style>
