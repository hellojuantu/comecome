<script setup lang="ts">
import { RouterLink } from 'vue-router'

const settingStore = useSettingStore()
const { t } = settingStore
const canReturnHome = computed(() => settingStore.isSetting || settingStore.isTools)
</script>

<template>
  <header class="home-header">
    <RouterLink class="brand-link" to="/" aria-label="C2Tab">
      <img src="/svg/logo.svg" width="24" height="24" alt="">
    </RouterLink>
    <div class="header-actions">
      <RouterLink
        v-if="!canReturnHome"
        class="settings-link"
        to="/tools/workspaces"
        :aria-label="t('工具', 'Tools')"
        :title="t('工具', 'Tools')"
      >
        <span i-carbon:grid aria-hidden="true" />
      </RouterLink>
      <RouterLink
        class="settings-link"
        :to="canReturnHome ? '/' : '/setting'"
        :aria-label="canReturnHome ? t('返回首页', 'Back to home') : t('设置', 'Settings')"
      >
        <span v-if="canReturnHome" i-carbon:home aria-hidden="true" />
        <span v-else i-carbon:settings-adjust aria-hidden="true" />
      </RouterLink>
    </div>
  </header>
</template>

<style scoped>
.home-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: min(100%, 1050px);
  margin: 0 auto 20px;
}

.brand-link {
  display: grid;
  width: 38px;
  height: 38px;
  place-items: center;
  border-radius: 9px;
}

.settings-link {
  display: grid;
  width: 38px;
  height: 38px;
  place-items: center;
  border: 1px solid color-mix(in srgb, var(--text-c) 14%, transparent);
  border-radius: 9px;
  color: var(--text-c);
  font-size: 18px;
}

.header-actions {
  display: flex;
  gap: 8px;
}

.brand-link:hover,
.brand-link:focus-visible,
.settings-link:hover,
.settings-link:focus-visible {
  background: var(--site-hover-c);
}
</style>
