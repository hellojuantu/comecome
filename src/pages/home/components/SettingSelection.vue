<script setup lang="ts">
import AppSelect from '@/components/AppSelect.vue'

defineProps<{
  title: string
  options: { label: string; value: string }[]
  modelValue: string
}>()

const emit = defineEmits<{ (event: 'update:modelValue', value: string): void }>()
</script>

<template>
  <label class="choice">
    <span>{{ title }}</span>
    <AppSelect :label="title" :model-value="modelValue" :options="options" @update:model-value="emit('update:modelValue', $event)" />
  </label>
</template>

<style scoped>
.choice {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(100px, 48%);
  align-items: center;
  gap: 14px;
  min-height: 44px;
  font-size: 14px;
}
</style>
