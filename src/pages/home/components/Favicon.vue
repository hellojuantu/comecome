<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { Site } from '@/types'
import { faviconCandidates, faviconColor } from '@/utils/favicon'
import { useSettingStore } from '@/stores/setting'

const props = defineProps<{ site: Site }>()
const settingStore = useSettingStore()
const candidates = computed(() => faviconCandidates(props.site.url, props.site.favicon))
const attempt = ref(0)
const loaded = ref(false)
const src = computed(() => candidates.value[attempt.value])
const initial = computed(() => Array.from(props.site.name.trim().toLocaleUpperCase())[0] ?? '•')
const color = computed(() => props.site.bgColor || faviconColor(props.site.url || props.site.name))

watch(candidates, () => {
  attempt.value = 0
  loaded.value = false
})

function tryNext() {
  loaded.value = false
  attempt.value += 1
}
</script>

<template>
  <span class="site-icon" :style="settingStore.iconStyle" aria-hidden="true">
    <span v-if="!loaded" class="site-initial" :style="{ backgroundColor: color }">{{ initial }}</span>
    <img
      v-if="src"
      :key="src"
      referrerpolicy="no-referrer"
      :src="src"
      alt=""
      width="20"
      height="20"
      loading="lazy"
      decoding="async"
      :class="{ 'site-image-ready': loaded }"
      @load="loaded = true"
      @error="tryNext"
    >
  </span>
</template>

<style scoped>
.site-icon {
  position: relative;
  display: inline-grid;
  flex: none;
  width: 20px;
  height: 20px;
  place-items: center;
}

.site-icon img {
  position: absolute;
  inset: 0;
  object-fit: contain;
  opacity: 0;
}

.site-icon .site-image-ready {
  opacity: 1;
}

.site-initial {
  display: grid;
  width: 100%;
  height: 100%;
  place-items: center;
  border-radius: 5px;
  color: white;
  font: 600 12px/1 system-ui, sans-serif;
}
</style>
