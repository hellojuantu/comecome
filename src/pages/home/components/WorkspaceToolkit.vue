<script setup lang="ts">
import { computed, nextTick, onMounted, ref, shallowRef } from 'vue'
import { parseWorkspaceDraft, suggestWorkspace } from '@/domain/workspaces'
import type { Workspace, WorkspaceDraft } from '@/domain/workspaces'
import { useWorkspaceStore } from '@/stores/workspaces'
import { useSettingStore } from '@/stores/setting'
import { LocalCompanionError, getLocalModelProvider, requestLocalModel } from '@/utils/local-companion'
import type { LocalModelProvider } from '@/utils/local-companion'

const settings = useSettingStore()
const { t } = settings
const store = useWorkspaceStore()
const provider = ref<LocalModelProvider | null>(null)
onMounted(async () => {
  provider.value = await getLocalModelProvider()
})
const intent = ref('')
const loading = ref(false)
const draft = ref<WorkspaceDraft>()
const editing = shallowRef<Workspace>()
const deleting = shallowRef<Workspace>()
const writing = ref(false)
const notice = ref('')
const nameInput = ref<HTMLInputElement>()
const validDraft = computed(() => parseWorkspaceDraft(draft.value))
function blankLink() {
  return { title: '', url: '' }
}

function edit(value: WorkspaceDraft | Workspace = { name: '', links: [blankLink()] }) {
  deleting.value = undefined
  editing.value = 'id' in value ? value : undefined
  draft.value = { name: value.name, links: value.links.map(link => ({ ...link })) }
  notice.value = ''
  nextTick(() => nameInput.value?.focus())
}

function protectPendingWrite(event: BeforeUnloadEvent) {
  event.preventDefault()
  event.returnValue = true
}

async function saveChange(write: () => Promise<boolean>, conflictMessage: string) {
  if (writing.value)
    return false
  writing.value = true
  window.addEventListener('beforeunload', protectPendingWrite)
  notice.value = ''
  try {
    if (await write())
      return true
    notice.value = conflictMessage
  }
  catch {
    notice.value = t('浏览器未能保存更改。', 'Your browser could not save these changes.')
  }
  finally {
    window.removeEventListener('beforeunload', protectPendingWrite)
    writing.value = false
  }
  return false
}

async function save() {
  const value = validDraft.value
  if (value && await saveChange(() => store.save(value, editing.value), t(
    '此工作空间已在其他标签页被修改或删除。草稿已保留，取消编辑可查看最新内容。',
    'This workspace changed in another tab. Your draft is still here. Cancel to see the latest version.',
  ))) {
    draft.value = undefined
    intent.value = ''
  }
}

function activate(event: Event) {
  if (event.target instanceof HTMLSelectElement) {
    const id = event.target.value
    deleting.value = undefined
    saveChange(() => store.activate(id), t('工作空间已被删除，请重新选择。', 'This workspace was deleted. Select another workspace.'))
  }
}

async function remove() {
  const original = deleting.value
  if (!original)
    return
  await saveChange(() => store.remove(original), t('工作空间已在其他标签页更改。请查看后再删除。', 'This workspace changed in another tab. Review it before deleting.'))
  deleting.value = undefined
}

function openAll() {
  for (const link of store.active?.links ?? [])
    window.open(link.url, '_blank', 'noopener,noreferrer')
  notice.value = t('若浏览器拦截了部分标签页，可逐个打开下方链接。', 'If your browser blocked any tabs, open those links individually below.')
}

function previewLocal() {
  const suggestion = suggestWorkspace(intent.value, settings.locale)
  if (suggestion)
    edit(suggestion)
  else
    notice.value = t('本地模板支持编程、研究、英语学习、办公和娱乐。也可以手动添加链接。', 'Local starters cover coding, research, English practice, daily work and entertainment. You can also add links by hand.')
}

async function previewModel() {
  const confirmedProvider = provider.value
  if (!confirmedProvider)
    return
  loading.value = true
  notice.value = ''
  try {
    const suggestion = parseWorkspaceDraft(await requestLocalModel('workspace', { prompt: intent.value.trim() }, confirmedProvider))
    if (suggestion)
      edit(suggestion)
    else
      notice.value = t('模型未返回有效的工作空间。每个链接都需要名称和完整的 HTTP(S) 地址。', 'The model returned an invalid workspace. Each link needs a title and an absolute HTTP(S) address.')
  }
  catch (error) {
    if (error instanceof LocalCompanionError && error.code === 'model-changed') {
      provider.value = await getLocalModelProvider()
      notice.value = t('模型已更换。请核对接收方后重新发送。', 'The model changed. Review the recipient before sending again.')
    }
    else {
      notice.value = t('无法生成建议，请检查本地服务的模型配置。', 'Could not generate a suggestion. Check the model configuration on your local companion.')
    }
  }
  finally {
    loading.value = false
  }
}
</script>

<template>
  <section class="workspace-tool" :inert="writing ? '' : undefined" :aria-label="t('工作空间', 'Workspaces')">
    <h2>{{ t('工作空间', 'Workspaces') }}</h2>
    <p v-if="!store.library" role="alert">
      {{ t('无法读取本机保存的工作空间。', 'The workspace data saved in this browser could not be read.') }}
    </p>
    <form v-else-if="draft" class="workspace-editor" @submit.prevent="save">
      <label>
        {{ t('工作空间名称', 'Workspace name') }}
        <input ref="nameInput" v-model="draft.name" required>
      </label>
      <fieldset v-for="(link, index) in draft.links" :key="index" class="workspace-row">
        <legend>{{ t('链接', 'Link') }} {{ index + 1 }}</legend>
        <label>{{ t('名称', 'Title') }}<input v-model="link.title" required></label>
        <label>{{ t('网址', 'URL') }}<input v-model="link.url" type="url" placeholder="https://" required></label>
        <button type="button" :aria-label="`${t('移除链接', 'Remove link')} ${index + 1}`" @click="draft.links.splice(index, 1)">
          {{ t('移除', 'Remove') }}
        </button>
      </fieldset>
      <div class="workspace-actions">
        <button type="button" @click="draft.links.push(blankLink())">
          {{ t('添加链接', 'Add link') }}
        </button>
        <button type="button" @click="draft = undefined; notice = ''">
          {{ t('取消', 'Cancel') }}
        </button>
        <button type="submit" class="primary" :disabled="!validDraft">
          {{ t('保存工作空间', 'Save workspace') }}
        </button>
      </div>
    </form>
    <template v-else>
      <div class="workspace-actions">
        <label v-if="store.active" class="workspace-selector">
          {{ t('当前工作空间', 'Active workspace') }}
          <select :value="store.active.id" @change="activate">
            <option v-for="item in store.library.workspaces" :key="item.id" :value="item.id">{{ item.name }}</option>
          </select>
        </label>
        <button type="button" :disabled="loading" @click="edit()">
          {{ t('新建工作空间', 'New workspace') }}
        </button>
      </div>
      <div v-if="store.active" class="workspace-current">
        <div class="workspace-actions">
          <button type="button" class="primary" @click="openAll">
            {{ t('打开所有链接', 'Open all links') }}
          </button>
          <button type="button" :disabled="loading" @click="edit(store.active)">
            {{ t('编辑', 'Edit') }}
          </button>
          <button type="button" @click="deleting = store.active">
            {{ t('删除', 'Delete') }}
          </button>
        </div>
        <div v-if="deleting?.id === store.active.id" class="workspace-actions">
          <span>{{ t('删除此工作空间？', 'Delete this workspace?') }}</span>
          <button type="button" @click="deleting = undefined">
            {{ t('取消', 'Cancel') }}
          </button>
          <button type="button" @click="remove">
            {{ t('确认删除', 'Confirm deletion') }}
          </button>
        </div>
        <ul>
          <li v-for="(link, index) in store.active.links" :key="index">
            <a :href="link.url" target="_blank" rel="noopener noreferrer">{{ link.title }}</a>
          </li>
        </ul>
      </div>
      <form class="workspace-starters" @submit.prevent="previewLocal">
        <label>
          {{ t('你想做什么？', 'What are you working on?') }}
          <input v-model="intent" maxlength="2000" :disabled="loading" :placeholder="t('例如，创建一个英语学习空间', 'For example, help me practise English')">
        </label>
        <p v-if="provider === 'ollama'">
          {{ t('Ollama 在本机处理上面的描述。', 'Ollama processes the description above on your device.') }}
        </p>
        <p v-else-if="provider === 'openai'">
          {{ t('点击发送后，OpenAI 会收到上面的描述。', 'Choosing Send to my model shares the description above with OpenAI.') }}
        </p>
        <div class="workspace-actions">
          <button type="submit" :disabled="!intent.trim() || loading">
            {{ t('预览本地模板', 'Preview local starter') }}
          </button>
          <button v-if="provider" type="button" :disabled="!intent.trim() || loading" @click="previewModel">
            {{ loading ? t('正在生成…', 'Generating…') : t('发送给我的模型', 'Send to my model') }}
          </button>
        </div>
      </form>
    </template>
    <p v-if="writing || notice" role="status">
      {{ writing ? t('正在保存…', 'Saving…') : notice }}
    </p>
  </section>
</template>

<style scoped>
.workspace-tool { display: grid; gap: 1.25rem; max-width: 48rem; color: var(--text-c); }
h2, p, ul { margin: 0; }
h2 { font-size: 1.15rem; }
p { color: var(--text-c-1); }
.workspace-current, .workspace-editor, .workspace-starters { display: grid; gap: 1rem; }
.workspace-actions { display: flex; flex-wrap: wrap; align-items: end; gap: .5rem; }
.workspace-starters { padding-top: 1.25rem; border-top: 1px solid color-mix(in srgb, currentColor 16%, transparent); }
label { display: grid; gap: .4rem; min-width: 0; font-size: .875rem; }
input, select, button { min-width: 0; min-height: 2.5rem; border-radius: .35rem; font: inherit; color: inherit; }
input, select { width: 100%; border: 1px solid color-mix(in srgb, currentColor 25%, transparent); padding: .45rem .65rem; background: var(--main-bg-c); font-size: 1rem; }
button { padding: .45rem .8rem; background: color-mix(in srgb, var(--text-c) 8%, var(--main-bg-c)); cursor: pointer; }
button:disabled { opacity: .5; cursor: default; }
.primary { color: var(--main-bg-c); background: var(--text-c); }
.workspace-row { min-width: 0; display: grid; grid-template-columns: 1fr 1.6fr auto; align-items: end; gap: .6rem; margin: 0; padding: .6rem 0; }
legend { font-size: .85rem; color: var(--text-c-1); }
ul { display: flex; flex-wrap: wrap; gap: .5rem 1rem; padding: 0; list-style: none; }
a { text-decoration: underline; text-underline-offset: .2em; overflow-wrap: anywhere; }
:where(input, select, button, a):focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }
@media (max-width: 36rem) {
  .workspace-row { grid-template-columns: 1fr; justify-items: start; }
  .workspace-row label { width: 100%; }
}
</style>
