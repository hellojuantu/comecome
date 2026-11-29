<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { personalizationPrompt } from '@/domain/ai-personalization'
import { useSettingStore } from '@/stores/setting'

const settings = useSettingStore()
const { t } = settings
const prompt = computed(() => personalizationPrompt(new URL('/', location.href).href, settings.locale))
const copyState = ref<'idle' | 'copied' | 'failed'>('idle')

let resetFeedback: ReturnType<typeof setTimeout>
onBeforeUnmount(() => clearTimeout(resetFeedback))

async function copyPrompt() {
  clearTimeout(resetFeedback)
  try {
    await navigator.clipboard.writeText(prompt.value)
    copyState.value = 'copied'
    resetFeedback = setTimeout(() => {
      copyState.value = 'idle'
    }, 1600)
  }
  catch {
    copyState.value = 'failed'
  }
}
</script>

<template>
  <section aria-labelledby="ai-heading">
    <div class="preference-row">
      <div>
        <h3 id="ai-heading">
          {{ t('整理书签', 'Organize bookmarks') }}
        </h3>
      </div>
      <div class="preference-actions">
        <button type="button" aria-live="polite" @click="copyPrompt">
          {{ copyState === 'copied' ? t('已复制', 'Copied') : t('复制提示词', 'Copy prompt') }}
        </button>
      </div>
    </div>
    <label v-if="copyState === 'failed'" class="tool-field">
      {{ t('请手动复制提示词', 'Copy the prompt manually') }}
      <textarea readonly rows="5" :value="prompt" @focus="($event.target as HTMLTextAreaElement).select()" />
    </label>
  </section>
</template>

<style scoped>
textarea { width: 100%; padding: .5rem; color: inherit; background: transparent; border: 1px solid var(--control-border-c); border-radius: 7px; font: inherit; }
</style>
