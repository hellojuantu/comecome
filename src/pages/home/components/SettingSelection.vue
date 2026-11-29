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
  <label class="preference-row">
    <span>{{ title }}</span>
    <AppSelect :label="title" :model-value="modelValue" :options="options" @update:model-value="emit('update:modelValue', $event)" />
  </label>
</template>
