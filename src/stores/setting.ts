import { usePreferredLanguages } from '@vueuse/core'
import { initialSettings } from '@/domain/preset'
import { parseStoredJson } from '@/domain/stored-json'
import type { Language, SettingItem, Settings } from '@/types'
import { iconStyleList, siteStyleList, themeList } from '@/utils'

const settingData = {
  theme: themeList,
  iconStyle: iconStyleList,
  siteStyle: siteStyleList,
}
type SettingKey = keyof typeof settingData

function settingOption<T>(options: SettingItem<T>[], name: string): T {
  const selected = options.find(option => option.enName === name)
  if (!selected)
    throw new Error(`Unknown settings option: ${name}`)
  return selected.value
}

export function normalizeSettings(raw: unknown): Settings {
  const next = initialSettings(raw)
  const defaults = initialSettings()
  for (const key of Object.keys(settingData) as SettingKey[]) {
    if (!settingData[key].some(item => item.enName === next[key]))
      next[key] = defaults[key]
  }
  return next
}

export const useSettingStore = defineStore('setting', () => {
  const route = useRoute()
  const isEditingBookmarks = computed(() => route.name === 'edit-bookmarks')
  const isBookmarkImport = computed(() => route.name === 'bookmark-import')
  const isAbout = computed(() => route.name === 'settings-about')
  const isConnections = computed(() => route.name === 'settings-connections')
  const isSetting = computed(() => route.name === 'setting' || isEditingBookmarks.value || isBookmarkImport.value || isAbout.value || isConnections.value)
  const cachedSettings = parseStoredJson<unknown>(localStorage.getItem('settings'))
  const settings = reactive(normalizeSettings(cachedSettings))
  const languages = usePreferredLanguages()
  function resolveLocale(value: Settings['locale']): Language {
    if (value !== 'auto')
      return value

    return languages.value[0]?.toLowerCase().startsWith('zh') ? 'zh-CN' : 'en'
  }

  const locale = computed(() => resolveLocale(settings.locale))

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
  const iconStyle = computed(() => settingOption(settingData.iconStyle, settings.iconStyle).style)
  const theme = computed(() => settingOption(settingData.theme, settings.theme))
  const isWhiteTheme = computed(() => settings.theme === 'MoonWhite')

  return {
    isWhiteTheme,
    theme,
    isSetting,
    isEditingBookmarks,
    isBookmarkImport,
    isAbout,
    isConnections,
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
