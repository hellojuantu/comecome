<script setup lang="ts">
import { useId } from 'vue'
import { NButton, NModal } from 'naive-ui'
import { useSettingStore } from '@/stores/setting'

defineProps<{ show: boolean; title: string; confirmLabel: string; busy: boolean }>()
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
  >
    <div :id="descriptionId">
      <slot />
    </div>
    <template #action>
      <NButton :disabled="busy" @click="emit('cancel')">
        {{ t('取消', 'Cancel') }}
      </NButton>
      <NButton type="error" :loading="busy" @click="emit('confirm')">
        {{ confirmLabel }}
      </NButton>
    </template>
  </NModal>
</template>
