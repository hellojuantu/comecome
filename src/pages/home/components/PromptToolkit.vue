<script setup lang="ts">
import type { PromptTemplate } from '@/types/prompt'
import { findPrompts, promptVariables, renderPrompt } from '@/domain/prompt-library'
import { deletePrompt, isPromptKey, loadPrompts, savePrompt } from '@/utils/prompt-storage'

const { t } = useSettingStore()
const templates = ref<PromptTemplate[]>([])
const selectedId = ref('')
const draft = ref<PromptTemplate | null>(null)
const original = shallowRef<PromptTemplate | null>(null)
const writing = ref(false)
const writeError = ref('')
const query = ref('')
const favoritesOnly = ref(false)
const visible = computed(() => findPrompts(templates.value, query.value, favoritesOnly.value))
const current = computed(() => visible.value.find(prompt => prompt.id === selectedId.value) ?? visible.value[0])
const values = reactive(new Map<string, string>())
const variables = computed(() => promptVariables(current.value?.body ?? ''))
const preview = computed(() => renderPrompt(current.value?.body ?? '', values))
const ready = computed(() => variables.value.every(name => values.get(name)?.trim()))
const status = ref('')
const loadError = ref(false)
const previewField = ref<HTMLTextAreaElement | null>(null)
const titleField = ref<HTMLInputElement | null>(null)
const platforms = [
  { name: 'ChatGPT', url: 'https://chatgpt.com/' },
  { name: 'Claude', url: 'https://claude.ai/new' },
  { name: 'Gemini', url: 'https://gemini.google.com/app' },
]

function refresh() {
  try {
    templates.value = loadPrompts()
    loadError.value = false
  }
  catch {
    loadError.value = true
  }
}
refresh()
useEventListener(window, 'storage', (event) => {
  if (event.storageArea === localStorage && isPromptKey(event.key))
    refresh()
})

watch(() => current.value?.id, () => {
  values.clear()
  status.value = ''
})
watch(preview, () => {
  status.value = ''
})

function edit(prompt?: PromptTemplate) {
  original.value = prompt ?? null
  writeError.value = ''
  draft.value = prompt ? { ...prompt } : { id: '', title: '', body: '', category: '', favorite: false }
  status.value = ''
  nextTick(() => titleField.value?.focus())
}

async function save() {
  if (writing.value || !draft.value || !draft.value.title.trim() || !draft.value.body.trim())
    return
  try {
    writing.value = true
    writeError.value = ''
    const prompt = { ...draft.value, id: draft.value.id || crypto.randomUUID(), title: draft.value.title.trim(), category: draft.value.category.trim() }
    if (!await savePrompt(prompt, original.value)) {
      refresh()
      writeError.value = t('这条提示词已在另一标签页修改或删除。请复制要保留的草稿，然后取消编辑以查看最新内容。', 'This prompt changed or was deleted in another tab. Copy any draft text you want to keep, then cancel to see the latest version.')
      return
    }
    query.value = ''
    if (!prompt.favorite)
      favoritesOnly.value = false
    refresh()
    selectedId.value = prompt.id
    draft.value = null
  }
  catch {
    writeError.value = t('未能保存，草稿仍在这里。', 'Could not save. Your draft is still here.')
  }
  finally {
    writing.value = false
  }
}

async function remove(prompt: PromptTemplate) {
  if (writing.value || !window.confirm(t(`删除“${prompt.title}”？`, `Delete “${prompt.title}”?`)))
    return
  try {
    writing.value = true
    writeError.value = ''
    if (!await deletePrompt(prompt))
      writeError.value = t('这条提示词已在另一标签页修改或删除。请查看最新内容。', 'This prompt changed or was deleted in another tab. Review the latest version.')
    refresh()
  }
  catch {
    writeError.value = t('未能删除提示词。', 'Could not delete this prompt.')
  }
  finally {
    writing.value = false
  }
}

async function copy() {
  if (!ready.value)
    return
  writeError.value = ''
  try {
    await navigator.clipboard.writeText(preview.value)
    status.value = t('已复制。你可以把提示词粘贴到 AI 对话中。', 'Copied. Paste your prompt into an AI chat.')
  }
  catch {
    previewField.value?.focus()
    previewField.value?.select()
    status.value = t('无法访问剪贴板，请手动复制预览文本。', 'Clipboard unavailable. Copy the selected preview manually.')
  }
}

function fill(name: string, event: Event) {
  if (event.target instanceof HTMLTextAreaElement)
    values.set(name, event.target.value)
}
</script>

<template>
  <section class="tool-panel" :aria-label="t('提示词库', 'Prompt library')">
    <header class="tool-header">
      <h2 v-if="draft">
        {{ original ? t('编辑提示词', 'Edit prompt') : t('新增提示词', 'New prompt') }}
      </h2>
      <h2 v-else>
        {{ t('提示词库', 'Prompt library') }}
      </h2>
      <button v-if="!draft && !loadError && templates.length" class="tool-button" type="button" :disabled="writing" @click="edit()">
        {{ t('新增提示词', 'New prompt') }}
      </button>
    </header>
    <div v-if="loadError" role="alert">
      {{ t('无法读取此浏览器的提示词库。', 'Could not read this browser’s prompt library.') }}
      <button class="tool-button" type="button" @click="refresh">
        {{ t('重试', 'Retry') }}
      </button>
    </div>
    <form v-else-if="draft" class="tool-form" @submit.prevent="save">
      <label class="tool-field">{{ t('标题', 'Title') }}<input ref="titleField" v-model="draft.title" :readonly="writing" required></label>
      <label class="tool-field">{{ t('分类', 'Category') }}<input v-model="draft.category" :readonly="writing" :placeholder="t('可选', 'Optional')"></label>
      <label class="tool-field">{{ t('提示词模板', 'Prompt template') }}
        <textarea v-model="draft.body" :readonly="writing" required rows="6" :placeholder="t('用 {{主题}} 标记需要填写的内容。', 'Use {{topic}} for a value to fill in.')" />
      </label>
      <label class="check"><input v-model="draft.favorite" :disabled="writing" type="checkbox">{{ t('收藏', 'Favorite') }}</label>
      <div class="tool-footer">
        <button class="tool-button quiet" type="button" :disabled="writing" @click="draft = null; writeError = ''; status = ''">
          {{ t('取消', 'Cancel') }}
        </button>
        <button class="tool-button primary" type="submit" :disabled="writing || !draft.title.trim() || !draft.body.trim()">
          {{ t('保存提示词', 'Save prompt') }}
        </button>
      </div>
    </form>
    <div v-else-if="!templates.length" class="tool-intro">
      <p class="tool-description">
        {{ t('在这里保存常用提示词。', 'Save prompts you use often here.') }}
      </p>
      <button class="tool-button primary" type="button" :disabled="writing" @click="edit()">
        {{ t('新增提示词', 'New prompt') }}
      </button>
    </div>
    <div v-else class="library-columns">
      <div class="tool-form">
        <label class="tool-field">{{ t('查找提示词', 'Find prompts') }}<input v-model="query" type="search" :placeholder="t('标题、分类或内容', 'Title, category, or text')"></label>
        <label class="check"><input v-model="favoritesOnly" type="checkbox">{{ t('只看收藏', 'Favorites only') }}</label>
        <ul class="prompt-list">
          <li v-for="prompt in visible" :key="prompt.id">
            <button type="button" :aria-pressed="current?.id === prompt.id" @click="selectedId = prompt.id">
              {{ prompt.title }}
              <small v-if="prompt.category">{{ prompt.category }}</small>
            </button>
          </li>
        </ul>
        <p v-if="!visible.length">
          {{ t('没有匹配的提示词。', 'No matching prompts.') }}
        </p>
      </div>
      <div v-if="current" :key="current.id" class="tool-form">
        <div class="tool-actions prompt-heading">
          <h3>{{ current.title }}</h3>
          <button class="tool-button" type="button" :disabled="writing" @click="edit(current)">
            {{ t('编辑', 'Edit') }}
          </button>
          <button class="tool-button quiet" type="button" :disabled="writing" @click="remove(current)">
            {{ t('删除', 'Delete') }}
          </button>
        </div>
        <label v-for="name in variables" :key="name" class="tool-field">
          {{ name }}
          <textarea :value="values.get(name) ?? ''" rows="2" @input="fill(name, $event)" />
        </label>
        <label class="tool-field">{{ t('预览', 'Preview') }}<textarea ref="previewField" :value="preview" rows="4" readonly /></label>
        <div class="tool-actions prompt-destinations">
          <button class="tool-button primary" type="button" :disabled="!ready" @click="copy">
            {{ t('复制提示词', 'Copy prompt') }}
          </button>
          <a v-for="platform in platforms" :key="platform.name" :href="platform.url" target="_blank" rel="noopener noreferrer">
            {{ platform.name }}
          </a>
        </div>
      </div>
    </div>
    <p v-if="writeError || status" role="status">
      {{ writeError || status }}
    </p>
  </section>
</template>

<style scoped>
.library-columns {
  display: grid;
  grid-template-columns: minmax(12rem, 1fr) minmax(0, 1.7fr);
  gap: clamp(1.25rem, 3vw, 2rem);
}

.library-columns > .tool-form + .tool-form {
  border-inline-start: 1px solid var(--tool-line);
  padding-inline-start: clamp(1rem, 3vw, 2rem);
}

.check { display: flex; align-items: center; gap: .5rem; min-height: 2.25rem; cursor: pointer; }
.check input { width: 1.0625rem; height: 1.0625rem; margin: 0; accent-color: var(--text-c); }
.prompt-heading h3 { margin-inline-end: auto; overflow-wrap: anywhere; }
.prompt-list { display: grid; gap: .25rem; list-style: none; padding: 0; }
.prompt-list button {
  display: grid;
  gap: .15rem;
  width: 100%;
  min-height: 2.625rem;
  padding: .5rem .75rem;
  background: transparent;
  border-radius: .45rem;
  color: var(--text-c);
  text-align: start;
  font: inherit;
  overflow-wrap: anywhere;
  cursor: pointer;
}
.prompt-list button[aria-pressed=true] { background: var(--tool-surface); font-weight: 650; }
.prompt-list small { color: var(--text-c-1); font-weight: 400; }
.prompt-destinations a { padding: .4rem .25rem; text-decoration: underline; text-underline-offset: .2em; }

@media (max-width: 40rem) {
  .library-columns { grid-template-columns: minmax(0, 1fr); }
  .library-columns > .tool-form + .tool-form {
    padding-inline-start: 0;
    padding-top: 1rem;
    border-inline-start: 0;
    border-top: 1px solid var(--tool-line);
  }
}
</style>
