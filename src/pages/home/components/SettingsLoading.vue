<script setup lang="ts">
import { useSettingStore } from '@/stores/setting'

const { t } = useSettingStore()
</script>

<template>
  <div class="settings-loading" role="status" :aria-label="t('正在加载设置', 'Loading settings')">
    <svg viewBox="0 0 24 24" fill="none" stroke-width="2" aria-hidden="true">
      <circle cx="12" cy="12" r="10" stroke="currentColor" opacity=".16" />
      <circle cx="12" cy="12" r="10" stroke="currentColor" stroke-dasharray="18 45" stroke-linecap="round" />
    </svg>
  </div>
</template>

<style scoped>
.settings-loading {
  display: grid;
  min-height: 8rem;
  place-items: center;
  color: var(--text-c-1);
}

.settings-loading svg {
  width: 1.5rem;
  height: 1.5rem;
  animation: spin .85s linear infinite;
}

@keyframes spin {
  to { transform: rotate(1turn); }
}

@media (prefers-reduced-motion: reduce) {
  .settings-loading svg { animation: none; }
}
</style>
