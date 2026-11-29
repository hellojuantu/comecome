import { useMediaQuery } from '@vueuse/core'
import { computed } from 'vue'
import { useSettingStore } from '@/stores/setting'

const isSmScreen = useMediaQuery('(min-width: 640px)')

export function useDrag() {
  const settingStore = useSettingStore()

  const draggableOptions = computed(() => ({
    animation: 200,
    disabled: !settingStore.isEditingBookmarks,
    ghostClass: 'ghost',
    forceFallback: true,
    delay: isSmScreen.value ? 0 : 100,
    fallbackTolerance: 3,
  }))

  function handleStart() {
    document.body.style.cursor = 'pointer'
    settingStore.setIsDragging(true)
  }
  function handleEnd() {
    document.body.style.cursor = ''
    settingStore.setIsDragging(false)
  }

  return {
    draggableOptions,
    handleStart,
    handleEnd,
  }
}
