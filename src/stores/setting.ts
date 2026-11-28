import { usePreferredLanguages } from '@vueuse/core'
import { initialSettings } from '@/domain/preset'
import { isLegacyCatalogSettings } from '@/domain/settings-merge'
import { parseStoredJson } from '@/domain/stored-json'
import type { BuiltInCatalogSource, Language, SettingItem, Settings } from '@/types'
import { iconStyleList, mainlandSearchAttribute, searchList, siteStyleList, themeList } from '@/utils'

const settingData = {
  theme: themeList,
  search: [{ enName: 'auto' }, ...searchList],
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
  const isAbout = computed(() => route.name === 'settings-about')
  const isTools = computed(() => route.name === 'tools')
  const isSetting = computed(() => route.name === 'setting' || isEditingBookmarks.value || isAbout.value)
  const storedSettings = localStorage.getItem('settings')
  const cachedSettings = parseStoredJson<unknown>(storedSettings)
  const settings = reactive(normalizeSettings(cachedSettings))
  const regionalEngine = document.documentElement.hasAttribute(mainlandSearchAttribute) ? 'Bing' : 'Google'
  const defaultSearchEngine = computed(() => settings.search === 'auto' ? regionalEngine : settings.search)
  const hadImplicitCatalogSource = storedSettings === null || isLegacyCatalogSettings(cachedSettings)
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

  function restoreLegacyCatalogSource() {
    if (hadImplicitCatalogSource && settings.catalogSource === 'language')
      setSettings({ catalogSource: 'custom' })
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
    defaultSearchEngine,
    isWhiteTheme,
    theme,
    isSetting,
    isEditingBookmarks,
    isAbout,
    isTools,
    catalogSource,
    languageCatalogSource,
    settings,
    locale,
    t,
    bookmarkLabel,
    isDragging,
    setSettings,
    restoreLegacyCatalogSource,
    setIsDragging,
    iconStyle,
  }
})
