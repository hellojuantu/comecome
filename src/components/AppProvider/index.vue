<script setup lang="ts">
import { computed, watchEffect } from 'vue'
import {
  NConfigProvider,
  NMessageProvider,
  commonDark,
  commonLight,
  darkTheme,
  zhCN,
} from 'naive-ui'
import { useSettingStore } from '@/stores/setting'

const settingStore = useSettingStore()

watchEffect(() => {
  const root = document.documentElement
  root.lang = settingStore.locale
  root.classList.toggle('dark', settingStore.isDark)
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
  const { textColor1, textColor2, textColorBase } = settingStore.isDark ? commonDark : commonLight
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
    :theme="settingStore.isDark ? darkTheme : undefined"
    :theme-overrides="themeOverrides"
    :locale="settingStore.locale === 'zh-CN' ? zhCN : undefined"
    preflight-style-disabled
    style="position: relative;"
  >
    <NMessageProvider>
      <slot />
    </NMessageProvider>
  </NConfigProvider>
</template>
