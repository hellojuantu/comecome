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
  <section class="tool-panel" :inert="writing ? '' : undefined" :aria-label="t('工作空间', 'Workspaces')">
    <header class="tool-header">
      <h2 v-if="draft">
        {{ editing ? t('编辑工作空间', 'Edit workspace') : t('新建工作空间', 'New workspace') }}
      </h2>
      <h2 v-else>
        {{ t('工作空间', 'Workspaces') }}
      </h2>
      <button v-if="store.library && !draft && store.active" type="button" class="tool-button" :disabled="loading" @click="edit()">
        {{ t('新建工作空间', 'New workspace') }}
      </button>
    </header>
    <p v-if="!store.library" role="alert">
      {{ t('无法读取本机保存的工作空间。', 'The workspace data saved in this browser could not be read.') }}
    </p>
    <form v-else-if="draft" class="tool-form" @submit.prevent="save">
      <label class="tool-field">
        {{ t('工作空间名称', 'Workspace name') }}
        <input ref="nameInput" v-model="draft.name" required>
      </label>
      <fieldset v-for="(link, index) in draft.links" :key="index" class="workspace-row">
        <legend>{{ t('链接', 'Link') }} {{ index + 1 }}</legend>
        <label class="tool-field">{{ t('名称', 'Title') }}<input v-model="link.title" required></label>
        <label class="tool-field">{{ t('网址', 'URL') }}<input v-model="link.url" type="url" placeholder="https://" required></label>
        <button class="tool-button quiet remove-link" type="button" :aria-label="`${t('移除链接', 'Remove link')} ${index + 1}`" @click="draft.links.splice(index, 1)">
          {{ t('移除', 'Remove') }}
        </button>
      </fieldset>
      <div class="tool-actions">
        <button type="button" class="tool-button" @click="draft.links.push(blankLink())">
          {{ t('添加链接', 'Add link') }}
        </button>
      </div>
      <div class="tool-footer">
        <button type="button" class="tool-button quiet" @click="draft = undefined; notice = ''">
          {{ t('取消', 'Cancel') }}
        </button>
        <button type="submit" class="tool-button primary" :disabled="!validDraft">
          {{ t('保存工作空间', 'Save workspace') }}
        </button>
      </div>
    </form>
    <template v-else>
      <div v-if="store.active" class="tool-form">
        <div class="workspace-selection">
          <label class="tool-field">
            {{ t('当前工作空间', 'Active workspace') }}
            <select :value="store.active.id" @change="activate">
              <option v-for="item in store.library.workspaces" :key="item.id" :value="item.id">{{ item.name }}</option>
            </select>
          </label>
          <div class="tool-actions">
            <button type="button" class="tool-button primary" @click="openAll">
              {{ t('打开所有链接', 'Open all links') }}
            </button>
            <button type="button" class="tool-button" :disabled="loading" @click="edit(store.active)">
              {{ t('编辑', 'Edit') }}
            </button>
            <button type="button" class="tool-button quiet" @click="deleting = store.active">
              {{ t('删除', 'Delete') }}
            </button>
          </div>
        </div>
        <div v-if="deleting?.id === store.active.id" class="tool-actions">
          <span>{{ t('删除此工作空间？', 'Delete this workspace?') }}</span>
          <button type="button" class="tool-button quiet" @click="deleting = undefined">
            {{ t('取消', 'Cancel') }}
          </button>
          <button type="button" class="tool-button" @click="remove">
            {{ t('确认删除', 'Confirm deletion') }}
          </button>
        </div>
        <ul class="workspace-links">
          <li v-for="(link, index) in store.active.links" :key="index">
            <a :href="link.url" target="_blank" rel="noopener noreferrer">
              <span>{{ link.title }}</span>
              <small aria-hidden="true">{{ link.url }}</small>
            </a>
          </li>
        </ul>
      </div>
      <div v-else class="tool-intro">
        <p class="tool-description">
          {{ t('把同一项任务用到的链接放在一起，一次打开。', 'Group the links you open together for a task.') }}
        </p>
        <button type="button" class="tool-button primary" :disabled="loading" @click="edit()">
          {{ t('新建工作空间', 'New workspace') }}
        </button>
      </div>
      <form class="tool-form workspace-starters" @submit.prevent="previewLocal">
        <label class="tool-field">
          {{ t('你想做什么？', 'What are you working on?') }}
          <input v-model="intent" maxlength="2000" :disabled="loading" :placeholder="t('例如，创建一个英语学习空间', 'For example, help me practise English')">
        </label>
        <p v-if="provider === 'ollama'" class="tool-description">
          {{ t('Ollama 在本机处理上面的描述。', 'Ollama processes the description above on your device.') }}
        </p>
        <p v-else-if="provider === 'openai'" class="tool-description">
          {{ t('点击发送后，OpenAI 会收到上面的描述。', 'Choosing Send to my model shares the description above with OpenAI.') }}
        </p>
        <div class="tool-actions">
          <button type="submit" class="tool-button" :disabled="!intent.trim() || loading">
            {{ t('预览本地模板', 'Preview local starter') }}
          </button>
          <button v-if="provider" type="button" class="tool-button" :disabled="!intent.trim() || loading" @click="previewModel">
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
.workspace-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.5fr) auto;
  align-items: end;
  gap: .75rem;
  min-width: 0;
  margin: 0;
  padding: .65rem 0 0;
}

legend { padding: 0; font-weight: 650; }
.workspace-selection {
  display: flex;
  flex-wrap: wrap;
  align-items: end;
  gap: .75rem 1rem;
}
.workspace-selection label { flex: 1 1 12rem; }
.workspace-links { display: grid; list-style: none; padding: 0; }
.workspace-links a {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 1rem;
  padding: .6rem 0;
  border-top: 1px solid var(--tool-line);
}
.workspace-links a:hover span { text-decoration: underline; }
.workspace-links a span { overflow-wrap: anywhere; }
.workspace-links small { min-width: 0; max-width: 50%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--text-c-1); }
.workspace-starters { padding-top: 1.25rem; border-top: 1px solid var(--tool-line); }

@media (max-width: 36rem) {
  .workspace-row { grid-template-columns: minmax(0, 1fr) auto; }
  .workspace-row label { grid-column: 1 / -1; }
  .remove-link { justify-self: start; }
}
</style>
