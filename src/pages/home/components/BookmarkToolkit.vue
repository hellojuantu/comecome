<script setup lang="ts">
import { MAX_BOOKMARK_FILE_BYTES, parseBrowserBookmarks } from '@/domain/browser-bookmarks'
import { localSuggestions, modelBookmarks, previewImport, previewOrganization, readModelSuggestions } from '@/domain/bookmark-review'
import type { BookmarkReview, ReviewRow } from '@/domain/bookmark-review'
import { copyPreset } from '@/domain/preset'
import { LocalCompanionError, getLocalModelProvider, isLocalCompanionOrigin, requestLocalModel } from '@/utils/local-companion'

const settings = useSettingStore()
const sites = useSiteStore()
const { t, bookmarkLabel } = settings
const base = computed(() => sites.customCatalog ?? sites.visibleData)
const fileInput = ref<HTMLInputElement>()
const review = shallowRef<BookmarkReview>()
const reviewPage = ref(0)
const pageSize = 50
const reviewPages = computed(() => Math.ceil((review.value?.changes.length ?? 0) / pageSize))
const rows = computed(() => review.value?.changes.slice(reviewPage.value * pageSize, (reviewPage.value + 1) * pageSize))
const status = ref('')
const pending = ref(false)
const batch = ref(0)
const provider = ref<'ollama' | 'openai' | null>(null)
const outgoing = computed(() => modelBookmarks(base.value, bookmarkLabel))
const batchSize = 50
const batches = computed(() => Math.ceil(outgoing.value.length / batchSize))
const selection = computed(() => outgoing.value.slice(batch.value * batchSize, (batch.value + 1) * batchSize))
const eligible = computed(() => selection.value.length && selection.value.every(site => site.title.trim() && site.title.length <= 512 && site.url.length <= 8192))
let generation = 0
const labels = computed<Record<ReviewRow['kind'], string>>(() => ({
  add: t('添加', 'Add'),
  folder: t('文件夹', 'Folder'),
  duplicate: t('移除相同副本', 'Remove exact copy'),
  move: t('移动', 'Move'),
  rename: t('重命名', 'Rename'),
  tag: t('添加标签', 'Add tags'),
}))

if (isLocalCompanionOrigin()) {
  onMounted(async () => {
    provider.value = await getLocalModelProvider()
  })
}

function reset() {
  generation++
  reviewPage.value = 0
  review.value = undefined
  pending.value = false
  status.value = ''
}

watch([base, () => settings.locale, batch], reset, { flush: 'sync' })
onBeforeUnmount(reset)

function begin() {
  reset()
  return generation
}

async function importHtml() {
  const input = fileInput.value
  const file = input?.files?.[0]
  if (!input || !file)
    return
  input.value = ''
  const request = begin()
  if (file.size > MAX_BOOKMARK_FILE_BYTES) {
    status.value = t('请选择不超过 8 MiB 的文件。', 'Choose a file of 8 MiB or less.')
    return
  }
  pending.value = true
  try {
    const html = await file.text()
    if (request !== generation)
      return
    const { folders, skipped } = parseBrowserBookmarks(html)
    const name = file.name.replace(/\.html?$/i, '') || t('浏览器书签', 'Browser bookmarks')
    review.value = previewImport(base.value, folders, name, t('未归档', 'Unfiled'))
    if (skipped)
      status.value = t(`已跳过 ${skipped} 个非网页链接。`, `Skipped ${skipped} links without an HTTP or HTTPS address.`)
  }
  catch {
    status.value = t('无法导入。请使用浏览器导出的 HTML，最多 20,000 个书签、5,000 个文件夹和 48 层目录。', 'Choose a browser bookmark HTML export with up to 20,000 links, 5,000 folders and 48 folder levels.')
  }
  finally {
    if (request === generation)
      pending.value = false
  }
}

function organize() {
  begin()
  const suggestions = localSuggestions(base.value, copyPreset().data, bookmarkLabel)
  review.value = previewOrganization(base.value, suggestions, bookmarkLabel, true)
}

async function organizeWithModel() {
  const request = begin()
  const bookmarks = selection.value
  const confirmedProvider = provider.value
  if (!confirmedProvider || !eligible.value || !isLocalCompanionOrigin())
    return
  pending.value = true
  try {
    const raw = await requestLocalModel('organize', { bookmarks }, confirmedProvider)
    if (request !== generation)
      return
    const suggestions = readModelSuggestions(raw, bookmarks.map(site => site.id))
    review.value = previewOrganization(base.value, suggestions, bookmarkLabel, false)
  }
  catch (error) {
    if (request === generation && error instanceof LocalCompanionError && error.code === 'model-changed') {
      const updatedProvider = await getLocalModelProvider()
      if (request === generation) {
        provider.value = updatedProvider
        status.value = t('模型已更换。请核对接收方后重新发送。', 'The model changed. Review the recipient before sending again.')
      }
    }
    else if (request === generation) {
      status.value = t('模型未返回有效的整理预览，请检查本机服务后重试。', 'The model could not produce a valid preview. Check the local companion and try again.')
    }
  }
  finally {
    if (request === generation)
      pending.value = false
  }
}

function apply() {
  if (!review.value?.changes.length)
    return
  try {
    if (!sites.setCustomCatalogIfCurrent(review.value.catalog)) {
      reset()
      status.value = t('其他标签页已修改书签。请刷新并重新预览。', 'Bookmarks changed in another tab. Reload and preview again.')
      return
    }
    settings.setSettings({ catalogSource: 'custom' })
    reset()
    status.value = t('已保存到个人目录。', 'Saved to your personal directory.')
  }
  catch {
    status.value = t('浏览器未能保存更改，请检查本机存储空间。', 'Your browser could not save the changes. Check the available storage.')
  }
}
</script>

<template>
  <section class="bookmark-toolkit" aria-labelledby="bookmark-tools-title">
    <h2 id="bookmark-tools-title">
      {{ t('书签整理', 'Bookmark organizer') }}
    </h2>
    <div class="actions">
      <button type="button" :disabled="pending" @click="fileInput?.click()">
        {{ t('导入浏览器 HTML', 'Import browser HTML') }}
      </button>
      <input ref="fileInput" type="file" accept=".htm,.html,text/html" hidden @change="importHtml">
      <button type="button" :disabled="pending" @click="organize">
        {{ t('本机整理预览', 'Preview local organization') }}
      </button>
    </div>
    <details v-if="provider && batches">
      <summary>{{ t('使用模型整理', 'Organize with a model') }}</summary>
      <p>{{ provider === 'ollama' ? t('所选书签的名称和网址将交给本机 Ollama。', 'Your local Ollama model will receive the selected titles and URLs.') : t('所选书签的名称和网址将通过你的本机服务发送至 OpenAI。', 'Your companion will send the selected titles and URLs to OpenAI.') }}</p>
      <label v-if="batches > 1">
        {{ t('书签范围', 'Bookmarks') }}
        <select v-model.number="batch" :disabled="pending">
          <option v-for="page in batches" :key="page" :value="page - 1">
            {{ (page - 1) * batchSize + 1 }}–{{ Math.min(page * batchSize, outgoing.length) }}
          </option>
        </select>
      </label>
      <ul class="review-list">
        <li v-for="site in selection" :key="site.id">
          {{ site.title }} · {{ site.url }}
        </li>
      </ul>
      <button type="button" :disabled="pending || !eligible" @click="organizeWithModel">
        {{ t('发送并预览建议', 'Send and preview suggestions') }}
      </button>
      <p v-if="!eligible">
        {{ t('此范围内有名称超过 512 个字符、名称为空或网址超过 8192 个字符的书签，可使用本机整理。', 'Local organization supports this selection. Model titles must be 1–512 characters and URLs up to 8,192 characters.') }}
      </p>
    </details>
    <p v-if="pending" role="status">
      {{ t('正在准备预览…', 'Preparing preview…') }}
    </p>
    <div v-if="review" class="preview">
      <h3>{{ t(`待确认的更改（${review.changes.length}）`, `Changes to review (${review.changes.length})`) }}</h3>
      <template v-if="review.changes.length">
        <ul class="review-list">
          <li v-for="(row, index) in rows" :key="index">
            <strong>{{ labels[row.kind] }}</strong> · {{ row.title }} · {{ row.detail }}
            <small v-if="row.url">{{ row.url }}</small>
          </li>
        </ul>
        <div v-if="reviewPages > 1" class="actions">
          <button type="button" :disabled="!reviewPage" @click="reviewPage--">
            {{ t('上一页', 'Previous') }}
          </button>
          <span>{{ reviewPage + 1 }} / {{ reviewPages }}</span>
          <button type="button" :disabled="reviewPage + 1 >= reviewPages" @click="reviewPage++">
            {{ t('下一页', 'Next') }}
          </button>
        </div>
        <div class="actions">
          <button type="button" @click="apply">
            {{ t('应用到个人目录', 'Apply to personal directory') }}
          </button>
          <button type="button" @click="reset">
            {{ t('取消', 'Cancel') }}
          </button>
        </div>
      </template>
    </div>
    <p v-if="status" role="status">
      {{ status }}
    </p>
  </section>
</template>

<style scoped>
.bookmark-toolkit {
  display: grid;
  gap: 1rem;
  min-width: 0;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: .5rem;
}

button, select {
  padding: .45rem .7rem;
  border: 1px solid var(--setting-border-c);
  border-radius: .35rem;
  background: var(--site-hover-c);
  color: inherit;
  font: inherit;
  cursor: pointer;
}

button:disabled {
  opacity: .55;
  cursor: default;
}

summary {
  cursor: pointer;
}

details p, .preview h3 {
  margin: .6rem 0;
}

.review-list {
  max-height: 18rem;
  overflow: auto;
  margin: .75rem 0;
  padding-inline-start: 1.3rem;
  overflow-wrap: anywhere;
}

.review-list li + li {
  margin-block-start: .35rem;
}

small {
  display: block;
  color: var(--text-c-1);
}
</style>
