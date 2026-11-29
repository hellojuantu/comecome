<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef } from 'vue'
import { onBeforeRouteUpdate, useRouter } from 'vue-router'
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
const restoring = ref(false)
const confirmingRestore = ref(false)
let active = true
onBeforeUnmount(() => {
  active = false
})
const pending = shallowRef<Partial<Settings>[]>([])
const preferences = computed(() => Object.assign({}, settingStore.settings, ...pending.value) as Settings)
let lastSave = Promise.resolve()

function save(changes: Partial<Settings>) {
  pending.value = [...pending.value, changes]
  lastSave = lastSave.then(async () => {
    try {
      await siteStore.savePreferences(changes)
    }
    catch {
      message.error(t('无法在此浏览器中保存偏好设置。', 'Your browser could not save these preferences.'))
    }
    finally {
      pending.value = pending.value.slice(1)
    }
  })
}

// Home and the bookmark editor initialize from the committed preferences.
onBeforeRouteUpdate(() => lastSave)

async function restoreDefaults() {
  if (restoring.value)
    return
  restoring.value = true
  try {
    await lastSave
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
    restoring.value = false
  }
}

function choices<Value extends string>(items: readonly SettingChoice<Value>[]) {
  return items.map(item => ({ label: t(item.zh, item.en), value: item.value }))
}
</script>

<template>
  <section class="preferences" :aria-label="t('偏好设置', 'Preferences')" :aria-busy="restoring" :inert="restoring">
    <div class="preference-groups">
      <section aria-labelledby="appearance-heading">
        <h2 id="appearance-heading">
          {{ t('语言与外观', 'Language & appearance') }}
        </h2>
        <SettingSelection :model-value="preferences.locale" :title="t('界面语言', 'Interface language')" :options="choices(languageChoices)" @update:model-value="save({ locale: $event })" />
        <SettingSelection :model-value="preferences.theme" :title="t('主题配色', 'Theme palette')" :options="choices(themeChoices)" @update:model-value="save({ theme: $event })" />
        <SettingSelection :model-value="preferences.siteStyle" :title="t('明暗模式', 'Appearance')" :options="choices(appearanceChoices)" @update:model-value="save({ siteStyle: $event })" />
      </section>

      <section aria-labelledby="links-heading">
        <h2 id="links-heading">
          {{ t('书签与链接', 'Bookmarks & links') }}
        </h2>
        <SettingSelection :model-value="preferences.defaultProvider" :title="t('默认 AI 或搜索平台', 'Default AI or search engine')" :options="providerOptions" @update:model-value="save({ defaultProvider: $event })" />
        <SettingSelection :model-value="preferences.catalogSource" :title="t('目录来源', 'Catalog source')" :options="choices(catalogSourceChoices)" @update:model-value="save({ catalogSource: $event })" />
        <SettingSelection :model-value="preferences.iconStyle" :title="t('站点图标', 'Link icons')" :options="choices(iconChoices)" @update:model-value="save({ iconStyle: $event })" />
      </section>
      <BackupSettings class="preference-tools" />
      <section class="preference-tools" aria-labelledby="ai-settings-heading">
        <h2 id="ai-settings-heading">
          {{ t('AI 助手', 'AI assistant') }}
        </h2>
        <AiConnections />
      </section>
    </div>
    <SettingsActions>
      <SettingsContextAction @click="confirmingRestore = true">
        <template #icon>
          <span i-carbon:undo />
        </template>
        {{ t('恢复默认', 'Restore defaults') }}
      </SettingsContextAction>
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
    :mask-closable="!restoring"
    :close-on-esc="!restoring"
  >
    <p id="restore-defaults-details">
      {{ t('此设备上的自定义目录将被删除，目录来源和偏好设置将恢复为默认值。', 'This deletes the custom catalog on this device and restores the default catalog source and preferences.') }}
    </p>
    <p v-if="settingStore.driveUsed">
      {{ t('下次同步时，其他设备也会收到这些更改。', 'Other devices will receive these changes when they sync.') }}
    </p>
    <template #action>
      <NButton :disabled="restoring" @click="confirmingRestore = false">
        {{ t('取消', 'Cancel') }}
      </NButton>
      <NButton type="error" :loading="restoring" @click="restoreDefaults">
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
  .preference-tools .preference-row { grid-template-columns: minmax(0, 1fr) max(12.25rem, 60%); gap: 8px; }
  .preference-tools .preference-row button { padding-inline: 4px; }
}
@container (max-width: 17rem) {
  .preference-tools .preference-row { grid-template-columns: minmax(0, 1fr); gap: 4px; padding-block: 4px; }
}
.preference-tools h3 { margin: 0; font: inherit; }
.preference-tools .preference-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
.preference-tools .preference-row button { flex-basis: 0; }
.preference-tools .preference-row :is(h3, button) { overflow-wrap: anywhere; }
.preference-tools button { font: inherit; font-size: 14px; color: inherit; }
.preference-tools button { flex: 1 1 auto; min-height: 36px; border: 0; border-radius: .375rem; background: color-mix(in srgb, var(--text-c) 7%, var(--main-bg-c)); padding: 6px 10px; cursor: pointer; }
.preference-tools button:hover:enabled { background-color: var(--control-hover-c); }
@media (pointer: coarse) { .preference-tools button { min-height: 44px; } }
@media (pointer: coarse) and (forced-colors: none) {
  .preference-groups .app-select select,
  .preference-tools .preference-actions button {
    border-block: 4px solid transparent;
    border-radius: .375rem / calc(.375rem + 4px);
    background-clip: padding-box;
  }
}
.preference-tools button:disabled { opacity: .5; cursor: default; }
</style>
