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
  <section class="tool-panel ai-connections" aria-labelledby="ai-heading">
    <header class="tool-header">
      <h2 id="ai-heading">
        {{ t('用 AI 整理书签', 'Organize bookmarks with AI') }}
      </h2>
    </header>
    <p class="tool-description">
      {{ t('把提示词发给 Codex 或 Claude，让它用你的常用网站整理首页。', 'Paste the prompt into Codex or Claude to organize your favorite sites.') }}
    </p>
    <div class="tool-actions">
      <button class="tool-button primary" type="button" @click="copyPrompt">
        {{ t('复制提示词', 'Copy prompt') }}
      </button>
      <span v-if="copyState === 'copied'" class="copy-result" aria-live="polite">{{ t('已复制', 'Copied') }}</span>
    </div>
    <label v-if="copyState === 'failed'" class="tool-field">
      {{ t('请手动复制提示词', 'Copy the prompt manually') }}
      <textarea readonly rows="5" :value="prompt" @focus="($event.target as HTMLTextAreaElement).select()" />
    </label>
  </section>
</template>

<style scoped>
.ai-connections {
  --tool-line: color-mix(in srgb, var(--text-c) 18%, transparent);
  display: grid;
  grid-template-columns: minmax(0, 34rem);
  gap: .85rem;
  width: min(100%, 65.625rem);
  margin: 0 auto;
  padding: .25rem 0 1.5rem;
}
.copy-result { color: var(--text-c-1); font-size: .875rem; }
.ai-connections textarea { width: 100%; padding: .5rem; color: inherit; background: transparent; border: 1px solid var(--tool-line); border-radius: .45rem; font: inherit; }
</style>
