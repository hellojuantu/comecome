<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { MAX_BOOKMARK_FILE_BYTES, parseBrowserBookmarks } from '../bookmark-import'
import BookmarkReviewPanel from './BookmarkReviewPanel.vue'
import { previewDuplicates, previewImport } from '@/domain/bookmark-review'
import type { BookmarkReview } from '@/domain/bookmark-review'
import { useSettingStore } from '@/stores/setting'
import { useSiteStore } from '@/stores/site'

const settings = useSettingStore()
const sites = useSiteStore()
const { t, bookmarkLabel } = settings
const base = computed(() => sites.customCatalog ?? [])
const fileInput = ref<HTMLInputElement>()
const review = shallowRef<BookmarkReview>()
const source = ref<'import' | 'duplicates'>('import')
const reviewTitle = computed(() => ({
  import: t('审阅导入', 'Review import'),
  duplicates: t('重复书签', 'Duplicate bookmarks'),
})[source.value])
const emptyMessage = computed(() => ({
  import: t('没有要导入的新书签或文件夹。', 'No new bookmarks or folders to import.'),
  duplicates: t('同一文件夹内没有完全相同的书签。', 'No exact duplicates in the same folder.'),
})[source.value])
const importButton = ref<HTMLButtonElement>()
const duplicatesButton = ref<HTMLButtonElement>()
const titleElement = ref<HTMLHeadingElement>()
const personalCount = computed(() => base.value.reduce((total, category) =>
  total + category.groupList.reduce((count, group) => count + group.siteList.length, 0), 0))
const status = ref('')
const pending = ref(false)
let generation = 0

function reset() {
  generation++
  review.value = undefined
  pending.value = false
  status.value = ''
}

watch([base, () => settings.locale], reset, { flush: 'sync' })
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
      status.value = t(`已跳过 ${skipped} 个非网页链接。`, `Skipped ${skipped} link${skipped === 1 ? '' : 's'} without a valid HTTP or HTTPS address.`)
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
  begin('duplicates')
  review.value = previewDuplicates(base.value, bookmarkLabel)
}

watch(review, async (next, previous) => {
  await nextTick()
  if (next)
    titleElement.value?.focus()
  else if (previous)
    ({ import: importButton, duplicates: duplicatesButton })[source.value].value?.focus()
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
    status.value = t('已保存到自定义书签。', 'Saved to your custom bookmarks.')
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
        {{ personalCount ? t(`已有 ${personalCount} 个自定义书签。`, `${personalCount} custom bookmark${personalCount === 1 ? '' : 's'}.`) : t('选择浏览器导出的书签 HTML 文件，即可导入到自定义书签。', 'Import a bookmark HTML file from your browser into your custom bookmarks.') }}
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
</style>
