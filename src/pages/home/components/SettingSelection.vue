<script setup lang="ts">
defineProps<{
  title: string
  options: { label: string; value: string }[]
  modelValue: string
}>()

const emit = defineEmits<{ (event: 'update:modelValue', value: string): void }>()

function update(event: Event) {
  if (event.target instanceof HTMLSelectElement)
    emit('update:modelValue', event.target.value)
}
</script>

<template>
  <label class="choice">
    <span>{{ title }}</span>
    <span class="choice-control">
      <select :aria-label="title" :value="modelValue" @change="update">
        <option v-for="option in options" :key="option.value" :value="option.value">{{ option.label }}</option>
      </select>
    </span>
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
.choice-control { position: relative; min-width: 0; }
.choice-control::after {
  content: '';
  position: absolute;
  top: 50%;
  right: 12px;
  width: 6px;
  height: 6px;
  border-right: 1.5px solid currentColor;
  border-bottom: 1.5px solid currentColor;
  transform: translateY(-65%) rotate(45deg);
  pointer-events: none;
}
.choice select {
  appearance: none;
  width: 100%;
  min-height: 34px;
  padding: 5px 26px 5px 11px;
  border: 0;
  border-radius: 5px;
  color: var(--text-c);
  background: color-mix(in srgb, var(--text-c) 7%, var(--main-bg-c));
  font: inherit;
  cursor: pointer;
}
.choice select:hover { background: color-mix(in srgb, var(--text-c) 11%, var(--main-bg-c)); }
.choice select:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }
@media (forced-colors: active) {
  .choice select { appearance: auto; border: 1px solid; }
  .choice-control::after { display: none; }
}
</style>
