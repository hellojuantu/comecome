import { defineStore } from 'pinia'
import { computed, readonly, ref, shallowRef } from 'vue'
import { useRoute } from 'vue-router'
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
  function readSavedSettings(): Settings {
    return normalizeSettings(parseStoredJson<unknown>(localStorage.getItem('settings')))
  }
  const settings = shallowRef(readSavedSettings())
  const languages = usePreferredLanguages()
  function resolveLocale(value: Settings['locale']): Language {
    if (value !== 'auto')
      return value

    return languages.value[0]?.toLowerCase().startsWith('zh') ? 'zh-CN' : 'en'
  }

  const locale = computed(() => resolveLocale(settings.value.locale))

  function t(zh: string, en: string): string {
    return locale.value === 'zh-CN' ? zh : en
  }

  function bookmarkLabel(item: { name: string; enName?: string }): string {
    return t(item.name, item.enName ?? item.name)
  }

  function setSettings(changes: Partial<Settings>, alongside?: (writePreferences: () => void) => void): Promise<void> {
    return navigator.locks.request('c2tab.settings', () => {
      const next = normalizeSettings({ ...readSavedSettings(), ...changes })
      const writePreferences = () => localStorage.setItem('settings', JSON.stringify(next))
      if (alongside)
        alongside(writePreferences)
      else
        writePreferences()
      settings.value = next
    })
  }

  const isDragging = ref(false)
  function setIsDragging(status: boolean) {
    isDragging.value = status
  }
  const iconStyle = computed(() => settingOption(settingData.iconStyle, settings.value.iconStyle).style)
  const theme = computed(() => settingOption(settingData.theme, settings.value.theme))
  const isWhiteTheme = computed(() => settings.value.theme === 'MoonWhite')

  return {
    isWhiteTheme,
    theme,
    isSetting,
    isEditingBookmarks,
    isBookmarkImport,
    isAbout,
    isConnections,
    settings: readonly(settings),
    locale,
    t,
    bookmarkLabel,
    isDragging,
    readSavedSettings,
    setSettings,
    setIsDragging,
    iconStyle,
  }
})
