<script setup lang="ts">
import { computed, watchEffect } from 'vue'
import { usePreferredDark } from '@vueuse/core'
import {
  NConfigProvider,
  NMessageProvider,
  commonDark,
  commonLight,
  darkTheme,
  dateZhCN,
  zhCN,
} from 'naive-ui'
import { useSettingStore } from '@/stores/setting'

const settingStore = useSettingStore()
const systemPrefersDark = usePreferredDark()
const isDark = computed(() => {
  const mode = settingStore.settings.siteStyle
  return mode === 'dark' || (mode === 'auto' && systemPrefersDark.value)
})

watchEffect(() => {
  const root = document.documentElement
  root.lang = settingStore.locale
  root.classList.toggle('dark', isDark.value)
})

watchEffect(() => {
  for (const [key, value] of Object.entries(settingStore.theme)) {
    const variable = key.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`)
    document.documentElement.style.setProperty(`--${variable}`, value)
  }
})

defineOptions({
  name: 'AppProvider',
})

const themeOverrides = computed(() => {
  const { textColor1, textColor2, textColorBase } = isDark.value ? commonDark : commonLight
  return {
    common: {
      primaryColor: textColor2,
      primaryColorHover: textColor1,
      primaryColorPressed: textColorBase,
    },
    Input: {
      boxShadowFocus: 'none',
      boxShadowFocusError: 'none',
      boxShadowFocusWarning: 'none',
    },
  }
})
</script>

<template>
  <NConfigProvider
    :theme="isDark ? darkTheme : undefined"
    :theme-overrides="themeOverrides"
    :locale="settingStore.locale === 'zh-CN' ? zhCN : undefined"
    :date-locale="settingStore.locale === 'zh-CN' ? dateZhCN : undefined"
    preflight-style-disabled
    style="position: relative;"
  >
    <NMessageProvider>
      <slot />
    </NMessageProvider>
  </NConfigProvider>
</template>
