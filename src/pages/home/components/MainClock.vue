<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'

const time = ref('')
let timer: number

function updateTime() {
  const now = new Date()
  const hours = String(now.getHours()).padStart(2, '0')
  const minutes = String(now.getMinutes()).padStart(2, '0')
  time.value = `${hours}:${minutes}`
  timer = window.setTimeout(updateTime, 60_000 - now.getSeconds() * 1_000 - now.getMilliseconds())
}

onMounted(updateTime)
onBeforeUnmount(() => window.clearTimeout(timer))
</script>

<template>
  <time class="clock" :datetime="time">{{ time }}</time>
</template>

<style scoped>
.clock {
  display: block;
  color: var(--text-c);
  font-size: clamp(43px, 6vw, 62px);
  font-weight: 550;
  font-variant-numeric: tabular-nums;
  letter-spacing: -.06em;
  line-height: 1.15;
  text-align: center;
}
</style>
