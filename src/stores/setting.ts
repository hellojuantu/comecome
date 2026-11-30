import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import { usePreferredDark, usePreferredLanguages } from '@vueuse/core'
import { iconChoices, settingChoice, themeChoices } from '@/domain/settings'
import { useSavedStateStore } from '@/stores/saved-state'
import type { Language, Settings } from '@/types'

export const useSettingStore = defineStore('setting', () => {
  const route = useRoute()
  const isEditingBookmarks = computed(() => route.name === 'edit-bookmarks')
  const isBookmarkImport = computed(() => route.name === 'bookmark-import')
  const isAbout = computed(() => route.name === 'settings-about')
  const isSetting = computed(() => route.name === 'setting' || isEditingBookmarks.value || isBookmarkImport.value || isAbout.value)
  const driveCallback = computed(() => {
    const result = route.query.drive
    if ((route.name === 'home' || route.name === 'setting') && (result === 'connected' || result === 'denied' || result === 'error'))
      return result
    return undefined
  })
  const saved = useSavedStateStore()
  const languages = usePreferredLanguages()
  function resolveLocale(value: Settings['locale']): Language {
    if (value !== 'auto')
      return value

    return languages.value[0]?.toLowerCase().startsWith('zh') ? 'zh-CN' : 'en'
  }

  const locale = computed(() => resolveLocale(saved.settings.locale))

  function t(zh: string, en: string): string {
    return locale.value === 'zh-CN' ? zh : en
  }

  function bookmarkLabel(item: { name: string; enName?: string }): string {
    return t(item.name, item.enName ?? item.name)
  }

  const isDragging = ref(false)
  function setIsDragging(status: boolean) {
    isDragging.value = status
  }
  const systemPrefersDark = usePreferredDark()
  const isDark = computed(() => {
    const mode = saved.settings.siteStyle
    return mode === 'dark' || (mode === 'auto' && systemPrefersDark.value)
  })
  const iconStyle = computed(() => settingChoice(iconChoices, saved.settings.iconStyle).style)
  const theme = computed(() => settingChoice(themeChoices, saved.settings.theme).colors)
  const isWhiteTheme = computed(() => saved.settings.theme === 'MoonWhite')

  return {
    driveCallback,
    driveUsed: computed(() => saved.driveStatus !== undefined),
    isWhiteTheme,
    isDark,
    theme,
    isSetting,
    isEditingBookmarks,
    isBookmarkImport,
    isAbout,
    settings: computed(() => saved.settings),
    locale,
    t,
    bookmarkLabel,
    isDragging,
    setIsDragging,
    iconStyle,
  }
})
