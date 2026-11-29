<script setup lang="ts">
import { computed, ref } from 'vue'
import { personalizationPrompt } from '@/domain/ai-personalization'
import { useSettingStore } from '@/stores/setting'

const settings = useSettingStore()
const { t } = settings
const prompt = computed(() => personalizationPrompt(new URL('/', location.href).href, settings.locale))
const copyState = ref<'idle' | 'copied' | 'failed'>('idle')

async function copyPrompt() {
  try {
    await navigator.clipboard.writeText(prompt.value)
    copyState.value = 'copied'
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
          {{ t('用 AI 整理书签', 'Organize bookmarks with AI') }}
        </h3>
        <p class="preference-note">
          {{ t('把提示词发给 Codex 或 Claude。', 'Paste the prompt into Codex or Claude.') }}
        </p>
      </div>
      <div class="preference-actions">
        <button type="button" @click="copyPrompt">
          {{ t('复制提示词', 'Copy prompt') }}
        </button>
        <span v-if="copyState === 'copied'" role="status">{{ t('已复制', 'Copied') }}</span>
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
