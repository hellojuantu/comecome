import { usePreferredLanguages } from '@vueuse/core'
import { initialSettings } from '@/domain/preset'
import { parseStoredJson } from '@/domain/stored-json'
import type { BuiltInCatalogSource, Language, Settings } from '@/types'
import { iconStyleList, searchList, siteStyleList, themeList } from '@/utils'

const settingData = {
  theme: themeList,
  search: searchList,
  iconStyle: iconStyleList,
  siteStyle: siteStyleList,
}
type SettingKey = keyof typeof settingData

export function normalizeSettings(raw: unknown): Settings {
  const next = initialSettings(raw)
  const defaults = initialSettings()
  for (const key of Object.keys(settingData) as SettingKey[]) {
    if (!settingData[key].some(item => item.enName === next[key]))
      next[key] = defaults[key]
  }
  return next
}

function loadSettings(): Settings {
  return normalizeSettings(parseStoredJson<unknown>(localStorage.getItem('settings')))
}

export const useSettingStore = defineStore('setting', () => {
  const route = useRoute()
  const isEditingBookmarks = computed(() => route.name === 'edit-bookmarks')
  const isAbout = computed(() => route.name === 'settings-about')
  const isSetting = computed(() => route.name === 'setting' || isEditingBookmarks.value || isAbout.value)
  const settings = reactive(loadSettings())
  const languages = usePreferredLanguages()
  function resolveLocale(value: Settings['locale']): Language {
    if (value !== 'auto')
      return value

    return languages.value[0]?.toLowerCase().startsWith('zh') ? 'zh-CN' : 'en'
  }

  const locale = computed(() => resolveLocale(settings.locale))

  const languageCatalogSource = computed<BuiltInCatalogSource>(() => locale.value === 'zh-CN' ? 'mainland' : 'global')
  const catalogSource = computed(() => settings.catalogSource === 'language' ? languageCatalogSource.value : settings.catalogSource)

  function t(zh: string, en: string): string {
    return locale.value === 'zh-CN' ? zh : en
  }

  function bookmarkLabel(item: { name: string; enName?: string }): string {
    return t(item.name, item.enName ?? item.name)
  }

  function setSettings(newSettings: Partial<Settings>) {
    Object.assign(settings, normalizeSettings({ ...settings, ...newSettings }))
  }

  watch(settings, () => {
    localStorage.setItem('settings', JSON.stringify(settings))
  }, { deep: true })

  const isDragging = ref(false)
  function setIsDragging(status: boolean) {
    isDragging.value = status
  }
  const iconStyle = computed(() => (settingData.iconStyle.find(item => item.enName === settings.iconStyle) ?? settingData.iconStyle[0]).value.style)
  const theme = computed(() => (settingData.theme.find(item => item.enName === settings.theme) ?? settingData.theme[0]).value)
  const isWhiteTheme = computed(() => settings.theme === 'MoonWhite')

  return {
    isWhiteTheme,
    theme,
    isSetting,
    isEditingBookmarks,
    isAbout,
    catalogSource,
    languageCatalogSource,
    settings,
    locale,
    t,
    bookmarkLabel,
    isDragging,
    setSettings,
    setIsDragging,
    iconStyle,
  }
})
