<script setup lang="ts">
import {
  darkTheme,
  dateZhCN,
  useMessage,
  zhCN,
} from 'naive-ui'

const {
  primaryC,
  primaryLightC,
  primaryDarkC,
} = themeVars

defineOptions({
  name: 'AppProvider',
})

const themeOverrides = computed(() => {
  return {
    common: {
      primaryColor: primaryC.value,
      primaryColorHover: primaryLightC.value,
      primaryColorPressed: primaryDarkC.value,
    },
  }
})

function setupNaiveTools() {
  window.$message = useMessage()
}

const NaiveProviderContent = defineComponent({
  setup() {
    setupNaiveTools()
  },
  render() {
    return h('div')
  },
})
</script>

<template>
  <n-config-provider
    :theme="isDark ? darkTheme : undefined"
    :theme-overrides="themeOverrides"
    :locale="zhCN"
    :date-locale="dateZhCN"
    preflight-style-disabled
    style="position: relative;"
  >
    <n-message-provider>
      <slot />
      <NaiveProviderContent />
    </n-message-provider>
  </n-config-provider>
</template>
