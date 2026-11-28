<script setup lang="ts">
import type { PropType } from 'vue'
import { faviconCandidates, getRandomDarkColor } from '@/utils'
import { Site } from '@/types';

const props = defineProps({
  site: {
    type: Object as PropType<Site>,
    required: true,
  },
  siteIndex: {
    type: Number,
    required: true,
  },
  groupIndex: {
    type: Number,
    required: true,
  },
})

const siteStore = useSiteStore()

const { iconStyle } = useIconStyle()

const candidates = computed(() => faviconCandidates(props.site.url, props.site.favicon))
const attempt = ref(0)

watch(candidates, () => {
  attempt.value = 0
})

const src = computed(() => candidates.value[attempt.value] ?? '')

function handleFaviconError(site: Site) {
  if (attempt.value + 1 < candidates.value.length) {
    attempt.value += 1
    return
  }
  attempt.value = candidates.value.length
  siteStore.setGroupIndex(props.groupIndex)
  siteStore.setSiteIndex(props.siteIndex)
  if (site.bgColor)
    return
  siteStore.updateSite({
    ...site,
    bgColor: getRandomDarkColor(),
  })
}
</script>

<template>
  <div :style="iconStyle" h-18 w-18 md="h-22 w-22" lg="h-22 w-22">
    <img
      v-if="src"
      :src="src"
      h-full w-full
      decoding="async"
      referrerpolicy="no-referrer"
      @error="handleFaviconError(site)"
    >
    <div v-else :style="{ backgroundColor: site.bgColor }" h-full w-full flex-center scale-112 rounded-full text="white sm">
      {{ site.name.length > 0 ? site.name.toLocaleUpperCase().charAt(0) : 'c'}}
    </div>
  </div>
</template>
