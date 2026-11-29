<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { useSettingStore } from '@/stores/setting'

defineProps<{ saving?: boolean }>()
defineEmits<{ (event: 'save'): void }>()

const { t } = useSettingStore()
</script>

<template>
  <div class="settings-actions">
    <div class="settings-actions-bar" role="group" :aria-label="t('设置操作', 'Settings actions')">
      <div v-if="$slots.context" class="context">
        <slot name="context" />
      </div>
      <RouterLink to="/">
        {{ t('取消', 'Cancel') }}
      </RouterLink>
      <button class="save" type="button" :disabled="saving" @click="$emit('save')">
        {{ saving ? t('正在保存…', 'Saving…') : t('保存', 'Save') }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.settings-actions {
  --settings-bar-height: calc(60px + env(safe-area-inset-bottom));
  min-height: var(--settings-bar-height);
}

.settings-actions-bar {
  position: fixed;
  z-index: 9;
  inset: auto 0 0;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 18px;
  min-height: var(--settings-bar-height);
  padding: 0 max(16px, calc((100% - 1050px) / 2)) env(safe-area-inset-bottom);
  border-top: 1px solid color-mix(in srgb, currentColor 14%, transparent);
  background: var(--main-bg-c);
  color: var(--text-c);
  font-size: 14px;
  line-height: 1.45;
}

.save {
  min-height: 36px;
  padding: 0 16px;
  border-radius: 7px;
  background: var(--text-c);
  color: var(--main-bg-c);
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}
.context { margin-inline-end: auto; min-width: 0; }
.save:disabled { opacity: .6; cursor: default; }
</style>
