<script setup lang="ts" generic="T extends string">
import AppSelect from '@/components/AppSelect.vue'

defineProps<{
  title: string
  options: readonly { label: string; value: T }[]
  modelValue: T
}>()

const emit = defineEmits<{ (event: 'update:modelValue', value: T): void }>()
</script>

<template>
  <label class="choice">
    <span>{{ title }}</span>
    <AppSelect :label="title" :model-value="modelValue" :options="options" @update:model-value="emit('update:modelValue', $event)" />
  </label>
</template>

<style scoped>
.choice {
  --select-touch-inset: .25rem;
  display: grid;
  grid-template-columns: var(--preference-columns);
  align-items: center;
  gap: 14px;
  min-height: var(--preference-row-height);
  font-size: 14px;
}
@container (max-width: 21rem) {
  .choice {
    grid-template-columns: minmax(0, 1fr);
    gap: .25rem;
    padding-block: .25rem;
  }
}
@media (pointer: coarse) {
  .choice + .choice { margin-block-start: .25rem; }
}
</style>
