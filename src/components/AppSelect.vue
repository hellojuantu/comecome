<script setup lang="ts" generic="T extends string | number">
const props = defineProps<{
  modelValue: T
  options: readonly { value: T; label: string }[]
  label: string
  disabled?: boolean
}>()

const emit = defineEmits<{
  (event: 'update:modelValue', value: T): void
  (event: 'change', value: Event): void
  (event: 'focus', value: FocusEvent): void
}>()

function update(event: Event) {
  if (event.target instanceof HTMLSelectElement) {
    const option = props.options[event.target.selectedIndex]
    if (option) {
      emit('update:modelValue', option.value)
      emit('change', event)
    }
  }
}
</script>

<template>
  <span class="app-select" :class="{ compact: $slots.display }">
    <select :aria-label="label" :value="modelValue" :disabled="disabled" @change="update" @focus="emit('focus', $event)">
      <option v-for="option in options" :key="option.value" :value="option.value">
        {{ option.label }}
      </option>
    </select>
    <span v-if="$slots.display" class="selection-face" aria-hidden="true"><slot name="display" /></span>
  </span>
</template>

<style scoped>
.app-select {
  position: relative;
  display: inline-grid;
  align-items: center;
  min-width: 0;
  color: var(--text-c);
}
.app-select::after {
  content: '';
  position: absolute;
  inset-inline-end: .75rem;
  width: .375rem;
  height: .375rem;
  border-inline-end: .1rem solid currentColor;
  border-bottom: .1rem solid currentColor;
  transform: translateY(-25%) rotate(45deg);
  pointer-events: none;
}
select, .selection-face {
  grid-area: 1 / 1;
  border: 0;
  border-radius: .375rem;
}
select {
  appearance: none;
  width: 100%;
  min-width: 0;
  min-height: 2.25rem;
  padding: .3rem 1.8rem .3rem .7rem;
  color: inherit;
  background: color-mix(in srgb, var(--text-c) 7%, var(--main-bg-c));
  font: inherit;
  font-size: 1rem;
  cursor: pointer;
}
select:focus-visible, select:focus-visible + .selection-face {
  background: var(--control-focus-c);
}
select:disabled { cursor: default; opacity: .6; }
.compact {
  width: 3rem;
  flex: 0 0 auto;
}
.compact::after { inset-inline-end: .4rem; }
.compact select { position: absolute; inset: 0; height: 100%; opacity: 0; }
.selection-face {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 2.5rem;
  padding-inline-end: .65rem;
  pointer-events: none;
}
.compact select:disabled + .selection-face { opacity: .6; }
@media (hover: hover) and (pointer: fine) {
  select:enabled:hover { background: color-mix(in srgb, var(--text-c) 11%, var(--main-bg-c)); }
  .compact select:enabled:hover + .selection-face { background: var(--site-hover-c); }
}
@media (pointer: coarse) {
  select, .selection-face { min-height: 2.75rem; }
}
@media (pointer: coarse) and (forced-colors: none) {
  .app-select:not(.compact) select {
    border-block: var(--select-touch-inset, 0px) solid transparent;
    border-radius: .375rem / calc(.375rem + var(--select-touch-inset, 0px));
    background-clip: padding-box;
  }
}
@media (forced-colors: active) {
  .app-select::after, .selection-face { display: none; }
  .compact { width: auto; max-width: 42%; }
  .app-select select { appearance: auto; border: 1px solid; }
  .compact select { position: static; opacity: 1; }
}
</style>
