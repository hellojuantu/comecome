<script setup lang="ts">
import { useMessage } from 'naive-ui'
import SettingSelection from './SettingSelection.vue'
import BackupSettings from './BackupSettings.vue'
import SettingsActions from './SettingsActions.vue'
import { initialSettings } from '@/domain/preset'
import type { Settings } from '@/types'
import { iconStyleList, siteStyleList, themeList } from '@/utils'
import { useSettingStore } from '@/stores/setting'
import { useSiteStore } from '@/stores/site'

const settingStore = useSettingStore()
const siteStore = useSiteStore()
const { t } = settingStore
const router = useRouter()
const message = useMessage()
const saving = ref(false)
let active = true
onBeforeUnmount(() => {
  active = false
})
let baseline = settingStore.readSavedSettings()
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
  if (saving.value || !window.confirm(t('删除此设备上的自定义目录，并将目录来源和偏好设置恢复为默认值？', 'Delete the custom catalog on this device and reset the catalog source and preferences to their defaults?')))
    return
  saving.value = true
  try {
    await siteStore.restoreSavedState(undefined, initialSettings())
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

const languageOptions = computed(() => [
  { label: t('跟随系统', 'System language'), value: 'auto' },
  { label: '简体中文', value: 'zh-CN' },
  { label: 'English', value: 'en' },
])
const catalogSources = computed(() => [
  { label: t('默认', 'Default'), value: 'global' },
  { label: t('自定义', 'Custom'), value: 'custom' },
])

function setCatalogSource(source: string) {
  if (source === 'global' || source === 'custom')
    draft.catalogSource = source
}

const colorModeOptions = computed(() => siteStyleList.map(item => ({
  label: t(item.name, item.enName === 'auto' ? 'System appearance' : item.enName === 'dark' ? 'Dark' : 'Light'),
  value: item.enName,
})))

function choices(items: { name: string; enName: string }[]) {
  return items.map(item => ({
    label: t(item.name, items === themeList ? item.enName.replace(/([a-z])([A-Z])/g, '$1 $2') : item.enName),
    value: item.enName,
  }))
}

function setLocale(value: string) {
  if (value === 'auto' || value === 'zh-CN' || value === 'en')
    draft.locale = value
}
</script>

<template>
  <section class="preferences" :aria-label="t('偏好设置', 'Preferences')" :aria-busy="saving" :inert="saving">
    <div class="preference-groups">
      <section aria-labelledby="appearance-heading">
        <h2 id="appearance-heading">
          {{ t('语言与外观', 'Language & appearance') }}
        </h2>
        <SettingSelection :model-value="draft.locale" :title="t('界面语言', 'Interface language')" :options="languageOptions" @update:model-value="setLocale" />
        <SettingSelection v-model="draft.theme" :title="t('主题配色', 'Theme palette')" :options="choices(themeList)" />
        <SettingSelection v-model="draft.siteStyle" :title="t('明暗模式', 'Appearance')" :options="colorModeOptions" />
      </section>

      <section aria-labelledby="links-heading">
        <h2 id="links-heading">
          {{ t('书签与链接', 'Bookmarks & links') }}
        </h2>
        <SettingSelection :model-value="draft.catalogSource" :title="t('目录来源', 'Catalog source')" :options="catalogSources" @update:model-value="setCatalogSource" />
        <p v-if="draft.catalogSource === 'custom'" class="catalog-note">
          {{ t('在「编辑书签」中修改自定义目录。切换回来时，书签仍按你保存的顺序排列。', 'Open Edit bookmarks to change your custom catalog. When you switch back, your saved bookmarks appear in the same order.') }}
        </p>
        <SettingSelection v-model="draft.iconStyle" :title="t('站点图标', 'Link icons')" :options="choices(iconStyleList)" />
        <label class="switch-row">
          <span>{{ t('显示首页横幅', 'Show the home banner') }}</span>
          <input v-model="draft.showBanner" type="checkbox" role="switch">
        </label>
        <label class="switch-row">
          <span>{{ t('在新标签页打开链接', 'Open links in a new tab') }}</span>
          <input v-model="draft.openInNewTab" type="checkbox" role="switch">
        </label>
      </section>
    </div>

    <BackupSettings class="preference-backup" />
    <SettingsActions :saving="saving" @save="save">
      <template #context>
        <button class="restore-defaults" type="button" @click="restoreDefaults">
          {{ t('恢复默认', 'Restore defaults') }}
        </button>
      </template>
    </SettingsActions>
  </section>
</template>

<style scoped>
.preferences {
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
  gap: 24px clamp(32px, 6vw, 88px);
}
.preference-groups > section { min-width: 0; }
.preference-groups h2 {
  margin: 0 0 10px;
  font-size: 16px;
  font-weight: 650;
  letter-spacing: -.02em;
}
.catalog-note { margin: 0 0 6px; color: var(--text-c-1); font-size: 14px; }
.preference-backup {
  margin-top: 27px;
  padding-top: 25px;
  border-top: 1px solid color-mix(in srgb, currentColor 14%, transparent);
}
.restore-defaults {
  min-height: 2.75rem;
  color: var(--text-c-1);
  font: inherit;
  cursor: pointer;
}
.restore-defaults:hover { color: var(--text-c); }
.restore-defaults:focus-visible { outline: 2px solid var(--text-c); outline-offset: 2px; }
.switch-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 14px;
  min-height: 44px;
  cursor: pointer;
}
.switch-row input {
  flex: none;
  appearance: none;
  position: relative;
  width: 34px;
  height: 20px;
  margin: 0;
  background: color-mix(in srgb, var(--text-c) 35%, var(--main-bg-c));
  border-radius: 12px;
  cursor: pointer;
}
.switch-row input::before {
  content: '';
  position: absolute;
  inset: 3px auto auto 3px;
  width: 14px;
  height: 14px;
  background: var(--main-bg-c);
  border-radius: 50%;
}
.switch-row input:checked { background: var(--text-c); }
.switch-row input:checked::before { left: 17px; }
.switch-row input:focus-visible { outline: 2px solid currentColor; outline-offset: 3px; }

@media (max-width: 720px) {
  .preference-groups { grid-template-columns: minmax(0, 1fr); gap: 22px; }
  .preference-groups > section + section {
    padding-top: 20px;
    border-top: 1px solid color-mix(in srgb, currentColor 14%, transparent);
  }
  .preference-backup { margin-top: 22px; padding-top: 20px; }
}
@media (forced-colors: active) {
  .switch-row input { appearance: auto; }
  .switch-row input::before { display: none; }
}
</style>
