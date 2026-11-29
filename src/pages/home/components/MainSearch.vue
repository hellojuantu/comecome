<script setup lang="ts">
import type { FunctionDirective } from 'vue'
import { computed, inject, nextTick, onMounted, ref, watch } from 'vue'
import { onClickOutside, useEventListener } from '@vueuse/core'
import { loadedFaviconsKey } from '../loaded-favicons'
import AppSelect from '@/components/AppSelect.vue'
import type { BookmarkMention } from '@/domain/bookmark-mention'
import { bookmarkMentionAt, expandBookmarkMentions, insertBookmarkMention, retainBookmarkMentions } from '@/domain/bookmark-mention'
import { searchBookmarkMentions } from '@/domain/bookmark-search'
import { canMentionBookmark } from '@/domain/preset'
import { destinationUrl, destinations, parseLauncherQuery, providerOptions } from '@/domain/search-launcher'
import { bundledFaviconFiles } from '@/utils/bundled-favicons.js'
import { siteHost } from '@/utils/favicon'
import { loadGoogleSuggestions } from '@/utils/google-autocomplete'
import { useSettingStore } from '@/stores/setting'
import { useSiteStore } from '@/stores/site'

const emit = defineEmits<{
  (event: 'addBookmark', url: string): void
  (event: 'openSettings'): void
}>()
const settings = useSettingStore()
const sites = useSiteStore()
const gridIcons = inject(loadedFaviconsKey)
const { t } = settings
const searchPanel = ref<HTMLElement>()
const input = ref<HTMLInputElement>()
const suggestionList = ref<HTMLUListElement>()
const query = ref('')
const mentions = ref<BookmarkMention[]>([])
const caret = ref<number>()
let editSelection: { start: number; end: number } | undefined
const composing = ref(false)
const active = ref(false)
const selectedIndex = ref(-1)
const provider = ref(settings.settings.defaultProvider)
const availableProviders = computed(() => providerOptions.filter(option => option.value !== 'google' || !mentions.value.length))
const platform = computed(() => destinations[provider.value])
const platformIcon = computed(() => {
  const host = siteHost(platform.value.home)
  return host ? bundledFaviconFiles.get(host) : undefined
})
const placeholder = computed(() => provider.value === 'google'
  ? t('用 Google 搜索', 'Search Google')
  : t(`问 ${platform.value.label}`, `Ask ${platform.value.label}`))
const parsed = computed(() => parseLauncherQuery(query.value))
const activeMention = computed(() => {
  if (active.value && !composing.value && caret.value !== undefined && parsed.value.kind === 'text')
    return bookmarkMentionAt(query.value, caret.value, mentions.value)
  return undefined
})
const autocompleteTerm = computed(() => {
  if (!active.value || composing.value || mentions.value.length)
    return undefined

  const search = parsed.value
  if (search.kind === 'text' && search.term && search.term.length <= 200
    && !search.term.includes('@') && !/(?:\b[a-z][a-z\d+.-]*:\/\/|\bwww\.|\b(?:[\w-]+\.)+[a-z]{2,}(?::\d+)?[/?#])/i.test(search.term))
    return search.term
  return undefined
})
const googleSuggestions = ref<string[]>([])

watch(autocompleteTerm, (term, _, onCleanup) => {
  googleSuggestions.value = []
  if (!term)
    return

  const controller = new AbortController()
  const timer = window.setTimeout(async () => {
    const suggestions = await loadGoogleSuggestions(term, navigator.language, controller.signal)
    if (controller.signal.aborted)
      return
    googleSuggestions.value = suggestions
    nextTick(() => suggestionList.value?.scrollTo(0, 0))
  }, 200)
  onCleanup(() => {
    window.clearTimeout(timer)
    controller.abort()
  })
}, { flush: 'sync' })

type Option =
  | { kind: 'query'; label: string }
  | { kind: 'mention'; label: string; url: string; detail: string; icon?: string | HTMLImageElement }
  | { kind: 'addBookmark'; label: string; detail: string; url: string }
  | { kind: 'openSettings'; label: string; detail: string }

const options = computed<Option[]>(() => {
  if (!active.value || composing.value || !query.value.trim())
    return []

  if (activeMention.value) {
    return searchBookmarkMentions(sites.visibleData, activeMention.value.term, settings.locale, canMentionBookmark).map(({ site, category, group, href }) => {
      const host = siteHost(href)
      const bundled = host ? bundledFaviconFiles.get(host) : undefined
      const loaded = gridIcons?.get(site)
      return {
        kind: 'mention',
        label: settings.bookmarkLabel(site),
        url: href,
        detail: [settings.bookmarkLabel(category), settings.bookmarkLabel(group), host].filter(Boolean).join(' · '),
        icon: (loaded && loaded.getAttribute('src') !== bundled) ? loaded : bundled,
      }
    })
  }
  if (mentions.value.length)
    return []

  const search = parsed.value
  if (search.kind === 'actions') {
    return search.names.map(name => name === 'add'
      ? { kind: 'addBookmark', label: '/add', detail: t('添加书签', 'Add a bookmark'), url: search.argument }
      : { kind: 'openSettings', label: '/settings', detail: t('打开偏好设置', 'Open preferences') })
  }
  return autocompleteTerm.value
    ? googleSuggestions.value.map(label => ({ kind: 'query', label }))
    : []
})
// Draw the grid's decoded image so a local search cannot cause a remote request.
const vGridIcon: FunctionDirective<HTMLCanvasElement, HTMLImageElement> = (canvas, { value: image, oldValue }) => {
  if (image === oldValue)
    return
  // Let the grid repaint SVGs for the new color scheme before copying them.
  requestAnimationFrame(() => requestAnimationFrame(() => {
    if (!canvas.isConnected)
      return
    const scale = (18 * window.devicePixelRatio) / Math.max(image.naturalWidth, image.naturalHeight)
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
    canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height)
  }))
}

const selected = computed(() => options.value[selectedIndex.value])
const submitLabel = computed(() => {
  const search = parsed.value
  if (selected.value)
    return selected.value.label
  if (mentions.value.length)
    return placeholder.value
  if (search.kind === 'actions' && options.value.length === 1)
    return options.value[0].label
  if (search.kind !== 'text')
    return t('搜索', 'Search')
  return search.term ? placeholder.value : t(`打开 ${platform.value.label}`, `Open ${platform.value.label}`)
})
const hint = computed(() => {
  if (!active.value || composing.value || options.value.length)
    return ''
  const search = parsed.value
  if (activeMention.value)
    return t('没有找到匹配的书签。', 'No matching bookmarks.')
  if (!mentions.value.length && search.kind === 'unknownAction')
    return t('没有这个操作。输入 / 查看操作。', 'Unknown action. Type / to see actions.')
  return ''
})

watch([query, provider, activeMention, autocompleteTerm], () => {
  selectedIndex.value = activeMention.value ? 0 : -1
  if (activeMention.value)
    nextTick(() => suggestionList.value?.scrollTo(0, 0))
}, { flush: 'sync' })

function syncCaret() {
  const start = input.value?.selectionStart
  caret.value = start === input.value?.selectionEnd ? start ?? undefined : undefined
}

function setQuery(value: string, start?: number) {
  if (query.value === value)
    return
  mentions.value = retainBookmarkMentions(query.value, value, mentions.value, start)
  query.value = value
}

function rememberEdit() {
  const field = input.value
  if (field && field.selectionStart !== null && field.selectionEnd !== null)
    editSelection = { start: field.selectionStart, end: field.selectionEnd }
}

function onInput() {
  const field = input.value
  if (!field)
    return
  const selection = editSelection
  editSelection = undefined
  if (selection && selection.start < selection.end && query.value === field.value)
    mentions.value = mentions.value.filter(item => item.end <= selection.start || item.start >= selection.end)
  const start = selection ? Math.min(selection.start, field.selectionStart ?? selection.start) : undefined
  setQuery(field.value, start)
  syncCaret()
  active.value = true
}

function activate() {
  syncCaret()
  active.value = true
}

useEventListener(document, 'selectionchange', syncCaret)

function dismiss() {
  active.value = false
  selectedIndex.value = -1
}

function open(url: string) {
  dismiss()
  input.value?.blur()
  window.location.assign(url)
}

function choose(option: Option) {
  if (option.kind === 'query') {
    open(destinationUrl(provider.value, option.label))
  }
  else if (option.kind === 'mention') {
    const range = activeMention.value
    if (!range)
      return
    const inserted = insertBookmarkMention(query.value, range, option)
    setQuery(inserted.value, range.start)
    mentions.value = [...mentions.value, inserted.mention].sort((a, b) => a.start - b.start)
    if (provider.value === 'google')
      provider.value = 'chatgpt'
    caret.value = inserted.cursor
    input.value?.focus()
    nextTick(() => input.value?.setSelectionRange(inserted.cursor, inserted.cursor))
  }
  else {
    setQuery('')
    dismiss()
    input.value?.blur()
    if (option.kind === 'addBookmark')
      emit('addBookmark', option.url)
    else
      emit('openSettings')
  }
}

function submit() {
  if (composing.value)
    return
  if (selected.value) {
    choose(selected.value)
    return
  }
  if (activeMention.value) {
    if (options.value[0])
      choose(options.value[0])
    return
  }
  if (mentions.value.length) {
    open(destinationUrl(provider.value, expandBookmarkMentions(query.value, mentions.value).trim()))
    return
  }
  const search = parsed.value
  if (search.kind === 'unknownAction')
    return
  if (search.kind === 'actions') {
    active.value = true
    if (options.value.length === 1)
      choose(options.value[0])
    return
  }
  open(search.term ? destinationUrl(provider.value, search.term) : platform.value.home)
}

function submitFromInput(event: KeyboardEvent) {
  if (event.isComposing || event.keyCode === 229)
    return
  const option = selected.value
  if (event.altKey && option?.kind === 'mention') {
    event.preventDefault()
    open(option.url)
    return
  }
  submit()
}

function navigate(event: KeyboardEvent, step: number) {
  if (event.isComposing)
    return
  active.value = true
  if (!options.value.length)
    return
  event.preventDefault()
  const first = activeMention.value ? 0 : -1
  const count = options.value.length - first
  selectedIndex.value = first + (selectedIndex.value - first + step + count) % count
  nextTick(() => document.getElementById(`web-option-${selectedIndex.value}`)?.scrollIntoView({ block: 'nearest' }))
}

onMounted(() => {
  onClickOutside(searchPanel, dismiss)
})

useEventListener('keydown', (event: KeyboardEvent) => {
  if (event.isComposing || event.repeat || event.defaultPrevented)
    return
  const target = event.target
  if (target instanceof HTMLElement && (target.isContentEditable || target.closest('input, textarea, select, [role="textbox"]')))
    return
  const focusShortcut = event.key.toLowerCase() === 'k' && (event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey
  if (focusShortcut || (event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey)) {
    event.preventDefault()
    if (event.key === '/' && !query.value.trim())
      query.value = '/'
    active.value = true
    input.value?.focus()
  }
})
</script>

<template>
  <div class="search-wrap">
    <div ref="searchPanel" class="web-search" role="search" @focusout="(event) => { if (!$el.contains(event.relatedTarget)) dismiss() }">
      <AppSelect v-model="provider" :label="t('目标平台', 'Destination')" :options="availableProviders" @focus="dismiss" @change="input?.focus()">
        <template #display>
          <img v-if="platformIcon" :key="platformIcon" class="provider-icon" :src="platformIcon" alt="" width="28" height="28">
        </template>
      </AppSelect>
      <input
        ref="input" :value="query" type="text" autocomplete="off" class="web-query" :placeholder="placeholder" :aria-label="placeholder"
        role="combobox" aria-autocomplete="list" aria-controls="web-suggestions" :aria-expanded="!!options.length"
        :aria-activedescendant="selected ? `web-option-${selectedIndex}` : undefined" aria-keyshortcuts="/ Control+K Meta+K Alt+Enter"
        :aria-description="activeMention ? t('按 Alt+Enter 打开选中的书签。', 'Press Alt+Enter to open the selected bookmark.') : undefined"
        @beforeinput="rememberEdit" @input="onInput" @focus="activate" @click="activate" @keyup="syncCaret"
        @compositionstart="composing = true" @compositionend="composing = false; onInput()" @keydown.enter="submitFromInput"
        @keydown.down.exact="navigate($event, 1)" @keydown.up.exact="navigate($event, -1)"
        @keydown.ctrl.n.exact="navigate($event, 1)" @keydown.ctrl.p.exact="navigate($event, -1)"
        @keydown.esc="dismiss"
      >
      <button v-if="query" type="button" class="search-action clear-query" :aria-label="t('清空搜索', 'Clear search')" @click="setQuery(''); input?.focus()">
        <span i-carbon:close aria-hidden="true" />
      </button>
      <button type="button" class="search-action" :aria-label="submitLabel" @click="submit">
        <span i-carbon:search aria-hidden="true" />
      </button>
      <ul v-show="options.length" id="web-suggestions" ref="suggestionList" class="suggestions" :class="{ 'launcher-menu': options[0] && options[0].kind !== 'query' }" role="listbox" :aria-label="t('搜索建议', 'Search suggestions')">
        <li
          v-for="(item, i) in options" :id="`web-option-${i}`" :key="i" role="option" :aria-selected="i === selectedIndex"
          @mousedown.prevent @click="choose(item)"
        >
          <span v-if="item.kind !== 'query'" class="option-icon" aria-hidden="true">
            <img v-if="item.kind === 'mention' && typeof item.icon === 'string'" :src="item.icon" alt="" loading="lazy" width="18" height="18">
            <canvas v-else-if="item.kind === 'mention' && typeof item.icon === 'object'" :key="settings.isDark ? 'dark' : 'light'" v-grid-icon="item.icon" />
            <span v-else-if="item.kind === 'mention'" i-carbon:bookmark />
            <span v-else-if="item.kind === 'addBookmark'" i-carbon:bookmark-add />
            <span v-else i-carbon:settings />
          </span>
          <span class="option-name">{{ item.label }}</span>
          <small v-if="item.kind !== 'query'">{{ item.detail }}</small>
          <a
            v-if="item.kind === 'mention'"
            class="option-open"
            :href="item.url"
            rel="noopener noreferrer"
            tabindex="-1"
            aria-hidden="true"
            @click.stop
          >{{ t('打开', 'Open') }}</a>
        </li>
      </ul>
      <div v-if="hint" class="suggestions launcher-status" role="status">
        {{ hint }}
      </div>
    </div>
  </div>
</template>

<style scoped>
.search-wrap { display: flex; justify-content: center; margin: 26px auto; }
.web-search { position: relative; display: flex; align-items: center; width: min(100%, 460px); min-height: 48px; padding: 2px 6px; border: 1px solid color-mix(in srgb, currentColor 19%, transparent); border-radius: 14px; background: var(--main-bg-c); color: var(--text-c); }
.web-search:has(.web-query:focus-visible) { background: color-mix(in srgb, var(--text-c) 4%, var(--main-bg-c)); }
.search-action { position: relative; display: grid; place-items: center; flex: 0 0 38px; height: 38px; color: inherit; border-radius: 8px; }
.provider-icon { object-fit: contain; }
.search-action:focus-visible { background: var(--control-focus-c); }
.web-query { flex: 1; min-width: 0; height: 40px; padding: 0 .625rem; background: transparent; color: inherit; font: inherit; font-size: 16px; }
.web-query::placeholder { color: var(--text-c-1); opacity: .8; }
.search-action { font-size: 19px; background: transparent; cursor: pointer; }
.search-action:hover { background: var(--site-hover-c); }
.clear-query { font-size: 15px; }
.suggestions { position: absolute; z-index: 10; inset: calc(100% + 6px) 0 auto; max-height: 36vh; overflow-y: auto; margin: 0; padding: 4px; list-style: none; border: 1px solid color-mix(in srgb, currentColor 20%, transparent); border-radius: 10px; background: var(--main-bg-c); box-shadow: 0 6px 18px #0002; }
.suggestions li { display: flex; align-items: center; justify-content: space-between; gap: .75rem; cursor: pointer; padding: 9px 12px; border-radius: 6px; font-size: 15px; line-height: 1.4; }
.suggestions li:hover, .suggestions li[aria-selected="true"] { background: var(--site-hover-c); }
.option-name, .suggestions small { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.launcher-menu { padding: 5px; border-radius: 15px; background: color-mix(in srgb, var(--main-bg-c) 22%, white); }
html.dark .launcher-menu { background: color-mix(in srgb, var(--main-bg-c) 93%, var(--text-c)); }
.launcher-menu li { justify-content: flex-start; gap: 8px; min-height: 34px; padding: 5px 9px; border-radius: 9px; }
.launcher-menu li:hover { background: var(--control-hover-c); }
.launcher-menu li[aria-selected="true"] { background: var(--control-focus-c); }
.option-icon { flex: 0 0 18px; display: grid; place-items: center; font-size: 18px; }
.option-icon img, .option-icon canvas { width: 18px; height: 18px; object-fit: contain; }
.launcher-menu .option-name { flex: 0 0 auto; max-width: calc(100% - 44px); }
.launcher-menu small { min-width: 0; font-size: .925em; color: color-mix(in srgb, var(--text-c-1) 90%, var(--main-bg-c)); }
.launcher-menu li:has(.option-open) .option-name { max-width: min(52%, calc(100% - 86px)); }
.option-open {
  display: inline-flex;
  flex: none;
  align-items: center;
  align-self: stretch;
  justify-content: center;
  min-width: 44px;
  margin-block: -5px;
  margin-inline-start: auto;
  padding-inline: 8px;
  border-radius: 6px;
  color: var(--text-c-1);
  font-size: 13px;
  text-decoration: none;
}
.option-open:hover { background: var(--control-focus-c); color: var(--text-c); }
@media (forced-colors: active) {
  .launcher-menu li[aria-selected="true"] { outline: 1px solid Highlight; outline-offset: -1px; }
}
@media (max-width: 600px), (pointer: coarse) {
  .launcher-menu li { min-height: 44px; }
}
.launcher-status { padding: .65rem .85rem; font-size: .9rem; }
</style>
