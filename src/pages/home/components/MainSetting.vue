<script setup lang="ts">
import { iconStyleList, searchList, siteStyleList, themeList } from '@/utils'
import SettingSelection from './SettingSelection.vue'
import BackupSettings from './BackupSettings.vue'
import CatalogSettings from './CatalogSettings.vue'

const settingStore = useSettingStore()
const { t } = settingStore
const router = useRouter()
const draft = reactive({ ...settingStore.settings })
watch(() => ({ ...settingStore.settings }), saved => Object.assign(draft, saved))

function save() {
  settingStore.setSettings(draft)
  router.push('/')
}
const languageOptions = computed(() => [
  { label: t('跟随系统', 'System language'), value: 'auto' },
  { label: '简体中文', value: 'zh-CN' },
  { label: 'English', value: 'en' },
])
const colorModeOptions = computed(() => siteStyleList.map(item => ({
  label: t(item.name, item.enName === 'auto' ? 'System appearance' : item.enName === 'dark' ? 'Dark' : 'Light'),
  value: item.enName,
})))

function choices(items: { name: string, enName: string }[]) {
  return items.map(item => ({
    label: t(item.name, items === themeList ? item.enName.replace(/([a-z])([A-Z])/g, '$1 $2') : item.enName),
    value: item.enName,
  }))
}

function setLocale(value: string) {
  if (value === 'auto' || value === 'zh-CN' || value === 'en')
    draft.locale = value
}

const searchSwitches = computed(() => [
  { key: 'autocomplete', label: t('搜索时显示联想词', 'Show search suggestions') },
  { key: 'openInNewTab', label: t('在新标签页打开链接', 'Open links in a new tab') },
] as const)
</script>

<template>
  <section class="preferences" :aria-label="t('偏好设置', 'Preferences')">
    <div class="preference-groups">
      <section aria-labelledby="appearance-heading">
        <h2 id="appearance-heading">{{ t('语言与外观', 'Language & appearance') }}</h2>
        <SettingSelection :model-value="draft.locale" :title="t('界面语言', 'Interface language')" :options="languageOptions" @update:model-value="setLocale" />
        <SettingSelection v-model="draft.theme" :title="t('主题配色', 'Theme palette')" :options="choices(themeList)" />
        <SettingSelection v-model="draft.siteStyle" :title="t('明暗模式', 'Appearance')" :options="colorModeOptions" />
        <SettingSelection v-model="draft.iconStyle" :title="t('站点图标', 'Link icons')" :options="choices(iconStyleList)" />
        <label class="switch-row">
          <span>{{ t('显示首页横幅', 'Show the home banner') }}</span>
          <input v-model="draft.showBanner" type="checkbox" role="switch">
        </label>
      </section>

      <section aria-labelledby="search-heading">
        <h2 id="search-heading">{{ t('搜索与链接', 'Search & links') }}</h2>
        <SettingSelection v-model="draft.search" :title="t('默认搜索引擎', 'Default search engine')" :options="choices(searchList)" />
        <label v-for="item in searchSwitches" :key="item.key" class="switch-row">
          <span>{{ item.label }}</span>
          <input v-model="draft[item.key]" type="checkbox" role="switch">
        </label>
      </section>
    </div>

    <div class="preference-data">
      <CatalogSettings v-model="draft.catalogSource" :language="settingStore.resolveLocale(draft.locale)" />
      <BackupSettings />
    </div>
    <div class="preference-actions">
      <RouterLink to="/">{{ t('取消', 'Cancel') }}</RouterLink>
      <button type="button" @click="save">{{ t('保存设置', 'Save settings') }}</button>
    </div>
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
.preference-groups,
.preference-data {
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
.preference-data {
  align-items: start;
  margin-top: 27px;
  padding-top: 25px;
  border-top: 1px solid color-mix(in srgb, currentColor 14%, transparent);
}
.preference-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 18px;
  margin-top: 26px;
  padding-top: 18px;
  border-top: 1px solid color-mix(in srgb, currentColor 14%, transparent);
}

.preference-actions button {
  min-height: 36px;
  padding: 0 13px;
  border-radius: 7px;
  background: var(--text-c);
  color: var(--main-bg-c);
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}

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
  .preference-groups,
  .preference-data { grid-template-columns: minmax(0, 1fr); gap: 22px; }
  .preference-groups > section + section,
  .preference-data > :last-child {
    padding-top: 20px;
    border-top: 1px solid color-mix(in srgb, currentColor 14%, transparent);
  }
  .preference-data { margin-top: 22px; padding-top: 20px; }
}
@media (forced-colors: active) {
  .switch-row input { appearance: auto; }
  .switch-row input::before { display: none; }
}
</style>
