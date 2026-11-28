<script setup lang="ts">
import { RouterLink } from 'vue-router'

const settingStore = useSettingStore()
const { t } = settingStore
</script>

<template>
  <header class="home-header">
    <RouterLink class="wordmark" to="/" aria-label="ComeCome">
      <img src="/favicon.png" width="20" height="20" alt="">
      <span>ComeCome</span>
    </RouterLink>
    <RouterLink
      class="settings-link"
      :to="settingStore.isSetting ? '/' : '/setting'"
      :aria-label="settingStore.isSetting ? t('返回首页', 'Back to home') : t('设置', 'Settings')"
    >
      <span v-if="settingStore.isSetting" i-carbon:home aria-hidden="true" />
      <span v-else i-carbon:settings-adjust aria-hidden="true" />
    </RouterLink>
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

.wordmark {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  color: var(--text-c);
  font-size: 16px;
  font-weight: 700;
  letter-spacing: -.04em;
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

.settings-link:hover,
.settings-link:focus-visible {
  background: var(--site-hover-c);
}
</style>
