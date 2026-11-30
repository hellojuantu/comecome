<script setup lang="ts">
import { useId } from 'vue'

defineProps<{ label: string }>()
const labelId = useId()
</script>

<template>
  <div class="preference-row" role="group" :aria-labelledby="labelId">
    <h3 :id="labelId">
      {{ label }}
    </h3>
    <div class="preference-actions">
      <slot />
    </div>
  </div>
</template>

<style scoped>
.preference-row {
  display: grid;
  grid-template-columns: var(--preference-columns);
  align-items: center;
  gap: 14px;
  min-height: var(--preference-row-height);
}
h3 { margin: 0; font: inherit; overflow-wrap: anywhere; }
.preference-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
:slotted(button) {
  flex: 1 1 0;
  min-height: 36px;
  padding: 6px 4px;
  border: 0;
  border-radius: .375rem;
  background: color-mix(in srgb, var(--text-c) 7%, var(--main-bg-c));
  color: inherit;
  font: inherit;
  font-size: 14px;
  overflow-wrap: anywhere;
  cursor: pointer;
}
:slotted(button:hover:enabled) { background-color: var(--control-hover-c); }
:slotted(button:disabled) { opacity: .5; cursor: default; }
@container (max-width: 21rem) {
  .preference-row { grid-template-columns: minmax(0, 1fr) max(12.25rem, 60%); gap: 8px; }
}
@container (max-width: 17rem) {
  .preference-row { grid-template-columns: minmax(0, 1fr); gap: 4px; padding-block: 4px; }
}
@media (pointer: coarse) { :slotted(button) { min-height: 44px; } }
@media (pointer: coarse) and (forced-colors: none) {
  :slotted(button) {
    border-block: 4px solid transparent;
    border-radius: .375rem / calc(.375rem + 4px);
    background-clip: padding-box;
  }
}
</style>
