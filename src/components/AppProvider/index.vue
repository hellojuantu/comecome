<script setup lang="ts">
import { usePreferredDark } from '@vueuse/core'
import {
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
  const { primaryC, primaryLightC, primaryDarkC } = settingStore.theme
  return {
    common: {
      primaryColor: primaryC,
      primaryColorHover: primaryLightC,
      primaryColorPressed: primaryDarkC,
    },
  }
})
</script>

<template>
  <n-config-provider
    :theme="isDark ? darkTheme : undefined"
    :theme-overrides="themeOverrides"
    :locale="settingStore.locale === 'zh-CN' ? zhCN : undefined"
    :date-locale="settingStore.locale === 'zh-CN' ? dateZhCN : undefined"
    preflight-style-disabled
    style="position: relative;"
  >
    <n-message-provider>
      <slot />
    </n-message-provider>
  </n-config-provider>
</template>
