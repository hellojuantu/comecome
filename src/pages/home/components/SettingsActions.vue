<script setup lang="ts">
defineProps<{ saveLabel: string }>()
defineEmits<{ (event: 'save'): void }>()

const { t } = useSettingStore()
</script>

<template>
  <div class="settings-actions">
    <RouterLink to="/">
      {{ t('取消', 'Cancel') }}
    </RouterLink>
    <button type="button" @click="$emit('save')">
      {{ saveLabel }}
    </button>
  </div>
</template>

<style scoped>
.settings-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 18px;
  width: min(100%, 1050px);
  margin: 26px auto 0;
  padding-top: 18px;
  border-top: 1px solid color-mix(in srgb, currentColor 14%, transparent);
  color: var(--text-c);
  font-size: 14px;
  line-height: 1.45;
}

button {
  min-height: 36px;
  padding: 0 13px;
  border-radius: 7px;
  background: var(--text-c);
  color: var(--main-bg-c);
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}
</style>
