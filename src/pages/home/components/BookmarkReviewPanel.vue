<script setup lang="ts">
import type { ReviewRow } from '@/domain/bookmark-review'

const props = defineProps<{ changes: ReviewRow[]; isImport: boolean }>()
defineEmits<{ (event: 'apply' | 'cancel'): void }>()

const { t } = useSettingStore()
type Kind = ReviewRow['kind']
const groups = computed(() => {
  const byKind: Record<Kind, { label: string; icon: string; rows: ReviewRow[] }> = {
    duplicate: { label: t('移除重复书签', 'Remove duplicate copies'), icon: 'i-carbon-copy', rows: [] },
    folder: { label: t('新建文件夹', 'Create folders'), icon: 'i-carbon-folder', rows: [] },
    add: { label: t('添加书签', 'Add bookmarks'), icon: 'i-carbon-bookmark', rows: [] },
    move: { label: t('移动书签', 'Move bookmarks'), icon: 'i-carbon-folder-move-to', rows: [] },
    rename: { label: t('重命名书签', 'Rename bookmarks'), icon: 'i-carbon-edit', rows: [] },
    tag: { label: t('添加标签', 'Add tags'), icon: 'i-carbon-tag', rows: [] },
  }
  for (const row of props.changes)
    byKind[row.kind].rows.push(row)
  return Object.values(byKind).flatMap(group => group.rows.length ? [{ ...group, kind: group.rows[0].kind }] : [])
})
const expanded = ref<Kind>()
const page = ref(0)
const pageSize = 6
watch(() => props.changes, () => {
  const first = groups.value[0]?.kind
  expanded.value = (first === 'duplicate' || first === 'folder') ? first : undefined
  page.value = 0
}, { immediate: true })

function detail(row: ReviewRow) {
  if (row.kind === 'duplicate' || row.kind === 'add' || row.kind === 'folder')
    return t(`位于 ${row.detail}`, `In ${row.detail}`)
  if (row.kind === 'rename')
    return t(`改为 ${row.detail}`, `To ${row.detail}`)
  return row.detail
}

function toggle(kind: Kind) {
  expanded.value = expanded.value === kind ? undefined : kind
  page.value = 0
}
</script>

<template>
  <div class="review-panel">
    <p v-if="changes.length" class="summary">
      {{ t(`个人目录有 ${changes.length} 项待确认的更改。`, `${changes.length} proposed change${changes.length === 1 ? '' : 's'} to your personal bookmarks.`) }}
    </p>
    <p v-else class="summary">
      {{ isImport ? t('没有要导入的新书签或文件夹。', 'No new bookmarks or folders to import.') : t('你的书签已整理完毕。', 'Your bookmarks are already organized.') }}
    </p>
    <div v-if="changes.length" class="groups">
      <div v-for="group in groups" :key="group.kind" class="review-group">
        <button
          type="button" class="group-toggle"
          :aria-expanded="expanded === group.kind"
          :aria-controls="`review-${group.kind}`"
          @click="toggle(group.kind)"
        >
          <span class="kind-icon" :class="group.icon" aria-hidden="true" />
          <span class="group-label">{{ group.label }}</span>
          <span class="count">{{ group.rows.length }}</span>
          <span i-carbon:chevron-down class="chevron" aria-hidden="true" />
        </button>
        <div :id="`review-${group.kind}`" :hidden="expanded !== group.kind">
          <template v-if="expanded === group.kind">
            <ul class="rows">
              <li v-for="(row, index) in group.rows.slice(page * pageSize, (page + 1) * pageSize)" :key="index">
                <details v-if="row.url" :key="page">
                  <summary class="row">
                    <span class="row-name">{{ row.title }}</span>
                    <span class="row-detail">{{ detail(row) }}</span>
                    <span class="url-chevron" i-carbon:chevron-down aria-hidden="true" />
                  </summary>
                  <p class="url">
                    {{ row.url }}
                  </p>
                </details>
                <div v-else class="row">
                  <span class="row-name">{{ row.title }}</span>
                  <span class="row-detail">{{ detail(row) }}</span>
                </div>
              </li>
            </ul>
            <div v-if="group.rows.length > pageSize" class="pages">
              <small aria-live="polite">{{ page * pageSize + 1 }}–{{ Math.min((page + 1) * pageSize, group.rows.length) }} / {{ group.rows.length }}</small>
              <button type="button" :disabled="!page" :aria-label="t('上一页', 'Previous page')" @click="page--">
                <span i-carbon:chevron-left aria-hidden="true" />
              </button>
              <button type="button" :disabled="(page + 1) * pageSize >= group.rows.length" :aria-label="t('下一页', 'Next page')" @click="page++">
                <span i-carbon:chevron-right aria-hidden="true" />
              </button>
            </div>
          </template>
        </div>
      </div>
    </div>
    <slot />
    <div class="tool-footer">
      <button type="button" class="tool-button quiet" @click="$emit('cancel')">
        {{ changes.length ? t('取消', 'Cancel') : t('完成', 'Done') }}
      </button>
      <button v-if="changes.length" type="button" class="tool-button primary" @click="$emit('apply')">
        {{ t('应用更改', 'Apply changes') }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.summary { margin: -.85rem 0 1.45rem; color: var(--text-c-1); line-height: 1.5; }
.groups { overflow: hidden; border: 1px solid var(--tool-line); border-radius: .85rem; }
.review-group + .review-group { border-top: 1px solid var(--tool-line); }
button, summary { font: inherit; color: inherit; cursor: pointer; }
.group-toggle {
  display: grid;
  grid-template-columns: 1.25rem minmax(0, 1fr) auto 1rem;
  align-items: center;
  gap: .85rem;
  width: 100%;
  padding: 1rem 1.15rem;
  background: transparent;
  text-align: start;
}
.group-toggle:hover, .group-toggle[aria-expanded="true"] { background: var(--tool-surface); }
.group-label { font-weight: 600; }
.kind-icon, .chevron, .url-chevron { color: var(--text-c-1); }
.kind-icon { width: 1.2rem; height: 1.2rem; }
.count { font-size: .875rem; font-variant-numeric: tabular-nums; color: var(--text-c-1); }
.chevron, .url-chevron { font-size: .8rem; }
.group-toggle[aria-expanded="true"] .chevron, details[open] .url-chevron { transform: rotate(180deg); }
.rows { margin: 0; padding: 0 1.15rem 0 3.25rem; list-style: none; }
.rows li + li { border-top: 1px solid var(--tool-line); }
.row {
  display: grid;
  grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr) .8rem;
  gap: .7rem;
  align-items: baseline;
  padding: .65rem 0;
  overflow-wrap: anywhere;
  font-size: .86rem;
  line-height: 1.4;
}
.row::-webkit-details-marker { display: none; }
.row-detail, .url, .pages { color: var(--text-c-1); }
.url { margin: -.2rem 0 .75rem; overflow-wrap: anywhere; font-size: .8rem; line-height: 1.5; }
.pages { display: flex; align-items: center; justify-content: flex-end; gap: .5rem; padding: 0 .75rem .4rem; }
.pages button { display: grid; place-items: center; width: 2.5rem; min-height: 2.5rem; border-radius: .4rem; background: transparent; }
.pages small { margin-inline-end: .3rem; font-variant-numeric: tabular-nums; }
.pages button:hover, summary.row:hover { background: var(--tool-surface); }
button:disabled { opacity: .35; cursor: default; }
.tool-footer { margin-top: 1.45rem; }
.group-toggle:focus-visible { outline-offset: -3px; }
@media (max-width: 38rem) {
  .group-toggle { gap: .65rem; padding: .95rem .8rem; }
  .rows { padding: 0 .85rem 0 1.15rem; }
  .row { grid-template-columns: minmax(0, 1fr) .8rem; gap: .1rem .5rem; }
  .row-detail { grid-column: 1; }
  .url-chevron { grid-column: 2; grid-row: 1; }
}
</style>
