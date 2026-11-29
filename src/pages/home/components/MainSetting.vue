<script setup lang="ts">
import { onBeforeUnmount, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { NButton, NModal, useMessage } from 'naive-ui'
import SettingSelection from './SettingSelection.vue'
import AiConnections from './AiConnections.vue'
import BackupSettings from './BackupSettings.vue'
import SettingsActions from './SettingsActions.vue'
import SettingsContextAction from './SettingsContextAction.vue'
import { providerOptions } from '@/domain/search-launcher'
import { appearanceChoices, catalogSourceChoices, iconChoices, languageChoices, normalizeSettings, themeChoices } from '@/domain/settings'
import type { SettingChoice } from '@/domain/settings'
import type { Settings } from '@/types'
import { useSettingStore } from '@/stores/setting'
import { useSiteStore } from '@/stores/site'

const settingStore = useSettingStore()
const siteStore = useSiteStore()
const { t } = settingStore
const router = useRouter()
const message = useMessage()
const saving = ref(false)
const confirmingRestore = ref(false)
let active = true
onBeforeUnmount(() => {
  active = false
})
let baseline = { ...settingStore.settings }
const draft = reactive({ ...baseline })
watch(() => settingStore.settings, (saved) => {
  baseline = { ...saved }
  Object.assign(draft, saved)
})

async function save() {
  if (saving.value)
    return
  const changedFields = Object.entries(draft).filter(([key, value]) => value !== baseline[key as keyof Settings])
  const changes = Object.fromEntries(changedFields)
  saving.value = true
  try {
    await siteStore.savePreferences(changes)
    if (active)
      await router.push('/')
  }
  catch {
    if (active)
      message.error(t('无法在此浏览器中保存偏好设置。', 'Your browser could not save these preferences.'))
  }
  finally {
    saving.value = false
  }
}

async function restoreDefaults() {
  if (saving.value)
    return
  saving.value = true
  try {
    await siteStore.restoreSavedState(undefined, normalizeSettings())
    if (active) {
      message.success(t('已恢复默认设置。', 'Defaults restored.'))
      await router.push('/')
    }
  }
  catch {
    if (active)
      message.error(t('无法在此浏览器中恢复默认设置。', 'This browser could not restore the defaults.'))
  }
  finally {
    saving.value = false
  }
}

function choices<Value extends string>(items: readonly SettingChoice<Value>[]) {
  return items.map(item => ({ label: t(item.zh, item.en), value: item.value }))
}
</script>

<template>
  <section class="preferences" :aria-label="t('偏好设置', 'Preferences')" :aria-busy="saving" :inert="saving">
    <div class="preference-groups">
      <section aria-labelledby="appearance-heading">
        <h2 id="appearance-heading">
          {{ t('语言与外观', 'Language & appearance') }}
        </h2>
        <SettingSelection v-model="draft.locale" :title="t('界面语言', 'Interface language')" :options="choices(languageChoices)" />
        <SettingSelection v-model="draft.theme" :title="t('主题配色', 'Theme palette')" :options="choices(themeChoices)" />
        <SettingSelection v-model="draft.siteStyle" :title="t('明暗模式', 'Appearance')" :options="choices(appearanceChoices)" />
      </section>

      <section aria-labelledby="links-heading">
        <h2 id="links-heading">
          {{ t('书签与链接', 'Bookmarks & links') }}
        </h2>
        <SettingSelection v-model="draft.defaultProvider" :title="t('默认 AI 或搜索平台', 'Default AI or search engine')" :options="providerOptions" />
        <SettingSelection v-model="draft.catalogSource" :title="t('目录来源', 'Catalog source')" :options="choices(catalogSourceChoices)" />
        <p v-if="draft.catalogSource === 'custom'" class="catalog-note">
          {{ t('在「编辑书签」中修改自定义目录。切换回来时，书签仍按你保存的顺序排列。', 'Open Edit bookmarks to change your custom catalog. When you switch back, your saved bookmarks appear in the same order.') }}
        </p>
        <SettingSelection v-model="draft.iconStyle" :title="t('站点图标', 'Link icons')" :options="choices(iconChoices)" />
      </section>
      <BackupSettings class="preference-tools" />
      <section class="preference-tools" aria-labelledby="ai-settings-heading">
        <h2 id="ai-settings-heading">
          {{ t('AI 助手', 'AI assistant') }}
        </h2>
        <AiConnections />
      </section>
    </div>
    <SettingsActions :saving="saving" @save="save">
      <template #context>
        <SettingsContextAction @click="confirmingRestore = true">
          <template #icon>
            <span i-carbon:undo />
          </template>
          {{ t('恢复默认', 'Restore defaults') }}
        </SettingsContextAction>
      </template>
    </SettingsActions>
  </section>

  <NModal
    v-model:show="confirmingRestore"
    preset="dialog"
    :title="t('恢复默认', 'Restore defaults')"
    :aria-label="t('恢复默认', 'Restore defaults')"
    aria-describedby="restore-defaults-details"
    :show-icon="false"
    :closable="false"
    :mask-closable="!saving"
    :close-on-esc="!saving"
  >
    <p id="restore-defaults-details">
      {{ t('此设备上的自定义目录将被删除，目录来源和偏好设置将恢复为默认值。', 'This deletes the custom catalog on this device and restores the default catalog source and preferences.') }}
    </p>
    <template #action>
      <NButton :disabled="saving" @click="confirmingRestore = false">
        {{ t('取消', 'Cancel') }}
      </NButton>
      <NButton type="error" :loading="saving" @click="restoreDefaults">
        {{ t('恢复', 'Restore') }}
      </NButton>
    </template>
  </NModal>
</template>

<style scoped>
.preferences {
  --preference-row-height: 52px;
  --preference-columns: minmax(0, 1fr) max(13.5rem, 48%);
  width: min(100%, 1050px);
  margin: 0 auto;
  padding-block: 12px 28px;
  color: var(--text-c);
  font-size: 14px;
  line-height: 1.45;
}
.preference-groups {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 36px clamp(32px, 6vw, 88px);
}
.preference-groups > section { min-width: 0; container-type: inline-size; }
.preferences :deep(h2) {
  margin: 0 0 10px;
  font-size: 16px;
  font-weight: 650;
  letter-spacing: -.02em;
}
.catalog-note { margin: 0 0 6px; color: var(--text-c-1); font-size: 14px; }
@media (max-width: 720px) {
  .preference-groups { grid-template-columns: minmax(0, 1fr); gap: 22px; }
  .preference-groups > section + section {
    padding-top: 20px;
    border-top: 1px solid color-mix(in srgb, currentColor 14%, transparent);
  }
}
</style>

<style>
.preference-tools .preference-row {
  display: grid;
  grid-template-columns: var(--preference-columns);
  align-items: center;
  gap: 14px;
  min-height: var(--preference-row-height);
}
@container (max-width: 21rem) {
  .preference-tools .preference-row { grid-template-columns: minmax(0, 1fr); gap: 4px; padding-block: 4px; }
}
.preference-tools h3 { margin: 0; font: inherit; }
.preference-tools .preference-note { color: var(--text-c-1); font-size: 13px; margin: 2px 0 0; }
.preference-tools .preference-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
.preference-tools button { font: inherit; font-size: 14px; color: inherit; }
.preference-tools button { flex: 1 1 auto; min-height: 36px; border: 0; border-radius: .375rem; background: color-mix(in srgb, var(--text-c) 7%, var(--main-bg-c)); padding: 6px 10px; cursor: pointer; }
.preference-tools button:hover:enabled { background: var(--control-hover-c); }
@media (pointer: coarse) { .preference-tools button { min-height: 44px; } }
.preference-tools button:disabled { opacity: .5; cursor: default; }
</style>
