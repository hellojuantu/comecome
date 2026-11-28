<script setup lang="ts">
import { RouterLink } from 'vue-router'
import type { RouteLocationRaw } from 'vue-router'

defineProps<{ to?: RouteLocationRaw }>()
</script>

<template>
  <component :is="to ? RouterLink : 'button'" class="context-action" :to="to" :type="to ? undefined : 'button'">
    <span class="context-icon" aria-hidden="true"><slot name="icon" /></span>
    <span class="context-label"><slot /></span>
  </component>
</template>

<style scoped>
.context-action {
  appearance: none;
  display: inline-flex;
  align-items: center;
  gap: .45rem;
  width: fit-content;
  max-width: 100%;
  min-height: 2.75rem;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: pointer;
  color: var(--text-c-1);
  font: inherit;
  font-size: .875rem;
  text-align: start;
}

.context-action:hover { color: var(--text-c); }
.context-action:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }
.context-icon { display: grid; flex: none; }
.context-label { min-width: 0; overflow-wrap: anywhere; }
</style>
