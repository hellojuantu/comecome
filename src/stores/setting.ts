import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import { usePreferredLanguages } from '@vueuse/core'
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
    if (route.name === 'setting' && (result === 'connected' || result === 'denied' || result === 'error'))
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
  const iconStyle = computed(() => settingChoice(iconChoices, saved.settings.iconStyle).style)
  const theme = computed(() => settingChoice(themeChoices, saved.settings.theme).colors)
  const isWhiteTheme = computed(() => saved.settings.theme === 'MoonWhite')

  return {
    driveRevision: computed(() => saved.driveRevision),
    driveCallback,
    driveUsed: computed(() => saved.driveUsed),
    rememberDrive: saved.rememberDrive,
    isWhiteTheme,
    theme,
    isSetting,
    isEditingBookmarks,
    isBookmarkImport,
    isAbout,
    showLegacyWebDav: computed(() => route.query.backup === 'webdav'),
    settings: computed(() => saved.settings),
    locale,
    t,
    bookmarkLabel,
    isDragging,
    setIsDragging,
    iconStyle,
  }
})
