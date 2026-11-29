<script setup lang="ts">
import { useId } from 'vue'
import { NButton, NModal } from 'naive-ui'
import { useSettingStore } from '@/stores/setting'

const { returnFocusTo } = defineProps<{
  show: boolean
  title: string
  confirmLabel: string
  busy: boolean
  returnFocusTo?: HTMLButtonElement
}>()
const emit = defineEmits<{ cancel: []; confirm: [] }>()
const { t } = useSettingStore()
const descriptionId = useId()
</script>

<template>
  <NModal
    :show="show"
    preset="dialog"
    :title="title"
    :aria-label="title"
    :aria-describedby="descriptionId"
    :show-icon="false"
    :closable="false"
    :mask-closable="!busy"
    :close-on-esc="!busy"
    @update:show="emit('cancel')"
    @after-leave="returnFocusTo?.focus()"
  >
    <div :id="descriptionId">
      <slot />
    </div>
    <template #action>
      <NButton class="confirmation-action" :disabled="busy" @click="emit('cancel')">
        {{ t('取消', 'Cancel') }}
      </NButton>
      <NButton class="confirmation-action" type="error" :loading="busy" @click="emit('confirm')">
        {{ confirmLabel }}
      </NButton>
    </template>
  </NModal>
</template>

<style scoped>
@media (pointer: coarse) {
  .confirmation-action { min-height: 44px; }
}
</style>
