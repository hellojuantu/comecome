<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { dailyFeature } from '@/domain/preset'
import { useSettingStore } from '@/stores/setting'

const settingStore = useSettingStore()
const { t, bookmarkLabel } = settingStore
const today = ref(new Date())
const feature = computed(() => dailyFeature(today.value))
let timer: number

function updateDay() {
  const now = new Date()
  today.value = now
  const nextMidnight = new Date(now).setHours(24, 0, 0, 0)
  timer = window.setTimeout(updateDay, nextMidnight - now.getTime())
}

onMounted(updateDay)
onBeforeUnmount(() => window.clearTimeout(timer))
</script>

<template>
  <a
    v-if="feature"
    class="daily-bookmark"
    :href="feature.bookmark.url"
    :target="settingStore.settings.openInNewTab ? '_blank' : '_self'"
    rel="noopener noreferrer"
  >
    <img :src="feature.image" alt="" width="1440" height="480" loading="lazy" decoding="async">
    <div class="daily-label">
      <span>{{ t('今日书签', 'Daily bookmark') }}</span>
      <strong>{{ bookmarkLabel(feature.bookmark) }}</strong>
    </div>
  </a>
</template>

<style scoped>
.daily-bookmark {
  position: relative;
  display: flex;
  align-items: flex-end;
  width: min(100%, 1050px);
  min-height: 150px;
  margin: 20px auto 0;
  overflow: hidden;
  isolation: isolate;
  border-radius: 12px;
  background: #132849;
  color: #fff;
}

.daily-bookmark img {
  position: absolute;
  z-index: -2;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: 65% 55%;
}

.daily-bookmark::after {
  position: absolute;
  z-index: -1;
  inset: 0;
  background: linear-gradient(90deg, #0a1937dc, #0a193740 60%, transparent);
  content: '';
}

.daily-bookmark:hover strong {
  text-decoration: underline;
  text-underline-offset: .18em;
}

.daily-label {
  display: grid;
  gap: 6px;
  min-width: 0;
  padding: 22px 24px;
  font-size: 14px;
  line-height: 1.3;
}

.daily-label strong {
  font-size: clamp(20px, 3vw, 28px);
  overflow-wrap: anywhere;
}

@media (max-width: 700px) {
  .daily-bookmark {
    min-height: 126px;
  }

  .daily-label {
    padding: 15px;
  }
}
</style>
