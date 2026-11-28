<script setup lang="ts">
import dayjs from 'dayjs'

const time = ref('')

let timeInterval: NodeJS.Timer

function refreshTime() {
  time.value = dayjs().format('HH:mm')
}

function timing() {
  refreshTime()
  const nowMinute = time.value
  timeInterval = setInterval(() => {
    refreshTime()
    if (nowMinute !== time.value) {
      clearInterval(timeInterval)
      timeInterval = setInterval(refreshTime, 60000)
    }
  }, 1000)
}

onMounted(() => {
  timing()
})

onBeforeUnmount(() => {
  clearInterval(timeInterval)
})
</script>

<template>
  <div text-center>
    <div text-48>
      {{ time }}
    </div>
  </div>
</template>
