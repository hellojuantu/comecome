<script setup lang="ts">
import { computed, inject, ref, shallowRef, watch, watchEffect } from 'vue'
import { loadedFaviconsKey } from '../loaded-favicons'
import type { Site } from '@/types'
import { faviconCandidates, faviconColor } from '@/utils/favicon'
import { useSettingStore } from '@/stores/setting'

const props = defineProps<{ site: Site }>()
const settingStore = useSettingStore()
const candidates = computed(() => faviconCandidates(props.site.url, props.site.favicon))
const attempt = ref(0)
const loaded = shallowRef<HTMLImageElement>()
const gridIcons = inject(loadedFaviconsKey)
const src = computed(() => candidates.value[attempt.value])
const initial = computed(() => Array.from(props.site.name.trim().toLocaleUpperCase())[0] ?? '•')
const color = computed(() => props.site.bgColor || faviconColor(props.site.url || props.site.name))

watch(candidates, () => {
  attempt.value = 0
})
watch(src, () => {
  loaded.value = undefined
})

watchEffect((onCleanup) => {
  const site = props.site
  const image = loaded.value
  if (image && gridIcons) {
    gridIcons.set(site, image)
    onCleanup(() => gridIcons.delete(site))
  }
})

function imageLoaded(event: Event) {
  if (event.currentTarget instanceof HTMLImageElement && event.currentTarget.getAttribute('src') === src.value)
    loaded.value = event.currentTarget
}

function tryNext() {
  attempt.value += 1
}
</script>

<template>
  <span class="site-icon" :style="settingStore.iconStyle" aria-hidden="true">
    <span v-if="!src" class="site-initial" :style="{ backgroundColor: color }">{{ initial }}</span>
    <span v-else-if="!loaded" class="site-icon-placeholder" />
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
      @load="imageLoaded"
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

.site-icon-placeholder {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  border-radius: 50%;
  background: var(--control-hover-c);
}

@media (prefers-reduced-motion: no-preference) {
  .site-icon-placeholder::after {
    position: absolute;
    inset: 0;
    background: linear-gradient(90deg, transparent, light-dark(#ffffff59, #ffffff0e), transparent);
    animation: site-icon-sweep 1.4s linear infinite;
    content: '';
  }
}

@keyframes site-icon-sweep {
  from {
    transform: translateX(-100%);
  }

  to {
    transform: translateX(200%);
  }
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
