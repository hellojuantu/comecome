<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { MAX_BOOKMARK_FILE_BYTES, parseBrowserBookmarks } from '../bookmark-import'
import { LocalCompanionError, getLocalModelProvider, isLocalCompanionOrigin, requestBookmarkSuggestions } from '../local-companion'
import BookmarkReviewPanel from './BookmarkReviewPanel.vue'
import AppSelect from '@/components/AppSelect.vue'
import { modelBookmarks, previewDuplicates, previewImport, previewOrganization } from '@/domain/bookmark-review'
import type { BookmarkReview } from '@/domain/bookmark-review'
import { MODEL_BOOKMARK_BATCH_SIZE, MODEL_BOOKMARK_TITLE_LIMIT, MODEL_BOOKMARK_URL_LIMIT } from '@/domain/model-bookmark'
import type { LocalModelProvider } from '@/types/companion'
import { useSettingStore } from '@/stores/setting'
import { useSiteStore } from '@/stores/site'

const settings = useSettingStore()
const sites = useSiteStore()
const { t, bookmarkLabel } = settings
const base = computed(() => sites.customCatalog ?? [])
const fileInput = ref<HTMLInputElement>()
const review = shallowRef<BookmarkReview>()
const source = ref<'import' | 'local' | 'model'>('import')
const reviewTitle = computed(() => ({
  import: t('审阅导入', 'Review import'),
  local: t('重复书签', 'Duplicate bookmarks'),
  model: t('审阅整理建议', 'Review suggestions'),
})[source.value])
const emptyMessage = computed(() => ({
  import: t('没有要导入的新书签或文件夹。', 'No new bookmarks or folders to import.'),
  local: t('未找到同一文件夹中的完全相同的副本。', 'No exact duplicates in the same folder.'),
  model: t('模型没有建议更改。', 'The model suggested no changes.'),
})[source.value])
const importButton = ref<HTMLButtonElement>()
const duplicatesButton = ref<HTMLButtonElement>()
const modelButton = ref<HTMLButtonElement>()
const titleElement = ref<HTMLHeadingElement>()
const personalCount = computed(() => base.value.reduce((total, category) =>
  total + category.groupList.reduce((count, group) => count + group.siteList.length, 0), 0))
const status = ref('')
const pending = ref(false)
const batch = ref(0)
const provider = ref<LocalModelProvider | null>(null)
const outgoing = computed(() => modelBookmarks(base.value, bookmarkLabel))
const batchSize = MODEL_BOOKMARK_BATCH_SIZE
const batches = computed(() => Math.ceil(outgoing.value.length / batchSize))
const batchOptions = computed(() => Array.from({ length: batches.value }, (_, value) => ({
  value,
  label: `${value * batchSize + 1}–${Math.min((value + 1) * batchSize, outgoing.value.length)}`,
})))
const selection = computed(() => outgoing.value.slice(batch.value * batchSize, (batch.value + 1) * batchSize))
const eligible = computed(() => selection.value.length && selection.value.every(site =>
  site.title.trim() && site.title.length <= MODEL_BOOKMARK_TITLE_LIMIT && site.url.length <= MODEL_BOOKMARK_URL_LIMIT))
let generation = 0
if (isLocalCompanionOrigin()) {
  onMounted(async () => {
    provider.value = await getLocalModelProvider()
  })
}

function reset() {
  generation++
  review.value = undefined
  pending.value = false
  status.value = ''
}

watch([base, () => settings.locale, batch], reset, { flush: 'sync' })
onBeforeUnmount(reset)

function begin(next: typeof source.value) {
  reset()
  source.value = next
  return generation
}

async function importHtml() {
  const input = fileInput.value
  const file = input?.files?.[0]
  if (!input || !file)
    return
  input.value = ''
  const request = begin('import')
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
    review.value = previewImport(base.value, folders, bookmarkLabel)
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

function findDuplicates() {
  begin('local')
  review.value = previewDuplicates(base.value, bookmarkLabel)
}

async function organizeWithModel() {
  const request = begin('model')
  const bookmarks = selection.value
  const confirmedProvider = provider.value
  if (!confirmedProvider || !eligible.value || !isLocalCompanionOrigin())
    return
  pending.value = true
  try {
    const suggestions = await requestBookmarkSuggestions(bookmarks, confirmedProvider)
    if (request !== generation)
      return
    review.value = previewOrganization(base.value, suggestions, bookmarkLabel)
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

watch(review, async (next, previous) => {
  await nextTick()
  if (next)
    titleElement.value?.focus()
  else if (previous)
    ({ import: importButton, local: duplicatesButton, model: modelButton })[source.value].value?.focus()
})

async function apply() {
  if (pending.value || !review.value?.changes.length)
    return
  pending.value = true
  try {
    if (!await sites.saveCustomCatalog(review.value.catalog)) {
      reset()
      status.value = t('其他标签页已修改书签。请刷新并重新预览。', 'Bookmarks changed in another tab. Reload and preview again.')
      return
    }
    reset()
    status.value = t('已保存到个人目录。', 'Saved to your personal directory.')
  }
  catch {
    status.value = t('浏览器未能保存更改，请检查本机存储空间。', 'Your browser could not save the changes. Check the available storage.')
  }
  finally {
    pending.value = false
  }
}
</script>

<template>
  <section class="tool-panel bookmark-toolkit" :aria-label="t('导入书签', 'Import bookmarks')">
    <div v-show="!review" class="landing">
      <header class="tool-header">
        <h2>{{ t('导入书签', 'Import bookmarks') }}</h2>
      </header>
      <p class="tool-description">
        {{ personalCount ? t(`个人目录中有 ${personalCount} 个书签。`, `${personalCount} personal bookmark${personalCount === 1 ? '' : 's'}.`) : t('从浏览器导出 HTML 文件，导入到个人目录。', 'Import an HTML file exported from your browser.') }}
      </p>
      <div class="tool-actions">
        <button ref="importButton" class="tool-button primary" type="button" :disabled="pending" @click="fileInput?.click()">
          <span i-carbon:upload aria-hidden="true" />{{ t('选择 HTML 文件', 'Choose HTML file') }}
        </button>
        <input ref="fileInput" type="file" accept=".htm,.html,text/html" hidden @change="importHtml">
        <button v-if="personalCount" ref="duplicatesButton" class="tool-button" type="button" :disabled="pending" @click="findDuplicates">
          {{ t('查找重复书签', 'Find duplicates') }}
        </button>
      </div>
      <details v-if="provider && batches" class="model">
        <summary>{{ t('使用模型整理', 'Organize with a model') }}</summary>
        <p>{{ provider === 'ollama' ? t('所选书签的名称和网址将交给本机 Ollama。', 'Your local Ollama model will receive the selected titles and URLs.') : t('所选书签的名称和网址将通过你的本机服务发送至 OpenAI。', 'Your companion will send the selected titles and URLs to OpenAI.') }}</p>
        <label v-if="batches > 1" class="tool-field">
          {{ t('书签范围', 'Bookmarks') }}
          <AppSelect v-model="batch" :label="t('书签范围', 'Bookmarks')" :options="batchOptions" :disabled="pending" />
        </label>
        <ul>
          <li v-for="site in selection" :key="site.id">
            <strong>{{ site.title }}</strong> <span>{{ site.url }}</span>
          </li>
        </ul>
        <button ref="modelButton" class="tool-button" type="button" :disabled="pending || !eligible" @click="organizeWithModel">
          {{ t('发送并预览建议', 'Send and preview suggestions') }}
        </button>
        <p v-if="!eligible">
          {{ t(`发送给模型的书签名称须为 1–${MODEL_BOOKMARK_TITLE_LIMIT} 个字符，网址最多 ${MODEL_BOOKMARK_URL_LIMIT} 个字符。`, `Model titles must be 1–${MODEL_BOOKMARK_TITLE_LIMIT} characters and URLs up to ${MODEL_BOOKMARK_URL_LIMIT.toLocaleString('en-US')} characters.`) }}
        </p>
      </details>
    </div>
    <template v-if="review">
      <header class="tool-header">
        <h2 ref="titleElement" tabindex="-1">
          {{ reviewTitle }}
        </h2>
      </header>
      <BookmarkReviewPanel :changes="review.changes" :empty-message="emptyMessage" :saving="pending" @apply="apply" @cancel="reset">
        <p v-if="status" role="status">
          {{ status }}
        </p>
      </BookmarkReviewPanel>
    </template>
    <p v-if="pending || (status && !review)" role="status">
      {{ pending ? (review ? t('正在保存更改…', 'Saving changes…') : t('正在准备预览…', 'Preparing preview…')) : status }}
    </p>
  </section>
</template>

<style scoped>
.landing { display: grid; justify-items: start; gap: .75rem; }
.tool-actions { margin-top: .5rem; }
.tool-button [aria-hidden] { margin-inline-end: .45rem; }
.tool-header h2:focus { outline: none; }
.model { width: 100%; margin-top: .8rem; border-top: 1px solid var(--tool-line); padding: 1rem 0; }
.model summary { width: fit-content; color: var(--text-c-1); cursor: pointer; }
.model p, .model label, .model ul { margin: .8rem 0; }
.model .tool-field { width: fit-content; }
.model ul { max-height: 13rem; overflow: auto; padding: 0; list-style: none; }
.model li { display: grid; gap: .1rem; padding: .4rem 0; overflow-wrap: anywhere; }
.model li span { color: var(--text-c-1); font-size: .8rem; }
</style>
