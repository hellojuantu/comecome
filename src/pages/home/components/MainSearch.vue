<script setup lang="ts">
import { vOnClickOutside } from '@vueuse/components'
import AppSelect from '@/components/AppSelect.vue'
import { searchBookmarks } from '@/domain/bookmark-search'
import type { Provider } from '@/domain/search-launcher'
import { destinations, parseLauncherQuery, providers, toolAction } from '@/domain/search-launcher'
import { bundledFaviconFiles } from '@/utils/bundled-favicons.js'
import { siteHost } from '@/utils/favicon'
import { useSettingStore } from '@/stores/setting'
import { useSiteStore } from '@/stores/site'

const emit = defineEmits<{
  (event: 'addBookmark', url: string): void
  (event: 'openSettings'): void
}>()
const settings = useSettingStore()
const sites = useSiteStore()
const { t } = settings
const input = ref<HTMLInputElement>()
const query = ref('')
const active = ref(false)
const selectedIndex = ref(-1)
const provider = ref<Provider>('chatgpt')
const providerOptions = providers.map(value => ({ label: destinations[value].label, value }))
const platform = computed(() => destinations[provider.value])
const platformIcon = computed(() => {
  const host = siteHost(platform.value.home)
  return host ? bundledFaviconFiles.get(host) : undefined
})
const placeholder = computed(() => provider.value === 'google'
  ? t('用 Google 搜索', 'Search Google')
  : t(`问 ${platform.value.label}`, `Ask ${platform.value.label}`))
const parsed = computed(() => parseLauncherQuery(query.value))
const bookmarks = computed(() => {
  const search = parsed.value
  if ((search.kind !== 'text' && !(search.kind === 'command' && search.command === 'bookmarks')) || !search.term)
    return []
  return searchBookmarks(sites.customCatalog ?? sites.visibleData, search.term, settings.locale)
})

type Option =
  | { kind: 'link'; label: string; url: string; detail?: string }
  | { kind: 'command'; label: string; prefix: string }
  | { kind: 'addBookmark'; label: string; detail: string; url: string }
  | { kind: 'openSettings'; label: string; detail: string }

function toolOption(tool: Parameters<typeof toolAction>[0], term: string): Option {
  return { kind: 'link', ...toolAction(tool, term) }
}

const options = computed<Option[]>(() => {
  if (!active.value || !query.value.trim())
    return []

  const search = parsed.value
  if (search.kind === 'choices')
    return search.commands.map(name => ({ kind: 'command', label: `@${name}`, prefix: `@${name} ` }))
  if (search.kind === 'actions') {
    return search.names.map(name => name === 'add'
      ? { kind: 'addBookmark', label: '/add', detail: t('添加书签', 'Add a bookmark'), url: search.argument }
      : { kind: 'openSettings', label: '/settings', detail: t('打开偏好设置', 'Open preferences') })
  }
  if (search.kind === 'unknownAction')
    return []

  const local = bookmarks.value.map(({ site, category, group }): Option => ({
    kind: 'link',
    label: settings.bookmarkLabel(site),
    url: site.url,
    detail: `${settings.bookmarkLabel(category)} · ${settings.bookmarkLabel(group)}`,
  }))
  if (search.kind === 'command') {
    if (!search.term)
      return []
    return search.command === 'bookmarks' ? local : [toolOption(search.command, search.term)]
  }
  if (search.intent === 'bookmarks')
    return local

  if (search.intent === 'code')
    return [toolOption('github', search.term), ...local]
  if (search.intent === 'research' && provider.value !== 'perplexity')
    return [toolOption('perplexity', search.term), ...local]
  return local
})
const selected = computed(() => options.value[selectedIndex.value])
const submitLabel = computed(() => {
  const search = parsed.value
  if (selected.value)
    return selected.value.label
  if (search.kind === 'command' && search.command !== 'bookmarks')
    return destinations[search.command].label
  if (search.kind === 'actions' && options.value.length === 1)
    return options.value[0].label
  if (search.kind !== 'text' || search.intent === 'bookmarks')
    return t('搜索', 'Search')
  return search.term ? placeholder.value : t(`打开 ${platform.value.label}`, `Open ${platform.value.label}`)
})
const hint = computed(() => {
  if (!active.value || options.value.length)
    return ''
  if (!query.value.trim())
    return t('输入 @ 查看快捷指令，输入 / 查看操作。', 'Type @ for shortcuts or / for actions.')
  const search = parsed.value
  if (search.kind === 'unknownAction')
    return t('没有这个操作。输入 / 查看操作。', 'Unknown action. Type / to see actions.')
  if (search.kind === 'choices')
    return t('没有这个指令。输入 @ 查看指令。', 'Unknown command. Type @ to see commands.')
  if (search.kind === 'command' && !search.term)
    return t(`在 @${search.command} 后输入关键词。`, `Type your query after @${search.command}.`)
  if ((search.kind === 'command' && search.command === 'bookmarks') || (search.kind === 'text' && search.intent === 'bookmarks'))
    return t('没有找到匹配的书签。', 'No matching bookmarks.')
  return ''
})

watch([query, provider], () => {
  selectedIndex.value = -1
}, { flush: 'sync' })

function dismiss() {
  active.value = false
  selectedIndex.value = -1
}

function open(url: string) {
  dismiss()
  input.value?.blur()
  if (settings.settings.openInNewTab)
    window.open(url, '_blank', 'noopener,noreferrer')
  else
    window.location.assign(url)
}

function choose(option: Option) {
  if (option.kind === 'command') {
    query.value = option.prefix
    input.value?.focus()
  }
  else if (option.kind === 'addBookmark' || option.kind === 'openSettings') {
    query.value = ''
    dismiss()
    input.value?.blur()
    if (option.kind === 'addBookmark')
      emit('addBookmark', option.url)
    else
      emit('openSettings')
  }
  else {
    open(option.url)
  }
}

function submit() {
  active.value = true
  if (selected.value) {
    choose(selected.value)
    return
  }
  const search = parsed.value
  if (search.kind === 'choices' || search.kind === 'unknownAction')
    return
  if (search.kind === 'actions') {
    if (options.value.length === 1)
      choose(options.value[0])
    return
  }
  if (search.kind === 'command' || search.intent === 'bookmarks') {
    if (options.value[0])
      choose(options.value[0])
    return
  }
  open(search.term ? toolAction(provider.value, search.term).url : platform.value.home)
}

function navigate(event: KeyboardEvent, step: number) {
  if (event.isComposing)
    return
  event.preventDefault()
  active.value = true
  const count = options.value.length + 1
  selectedIndex.value = (selectedIndex.value + 1 + step + count) % count - 1
  nextTick(() => document.getElementById(`web-option-${selectedIndex.value}`)?.scrollIntoView({ block: 'nearest' }))
}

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
    <div v-on-click-outside="dismiss" class="web-search" role="search" @focusout="(event) => { if (!$el.contains(event.relatedTarget)) dismiss() }">
      <AppSelect v-model="provider" :label="t('目标平台', 'Destination')" :options="providerOptions" :title="platform.label" @focus="dismiss" @change="input?.focus()">
        <template #display>
          <img v-if="platformIcon" :key="platformIcon" class="provider-icon" :src="platformIcon" alt="" width="20" height="20">
        </template>
      </AppSelect>
      <input
        ref="input" v-model="query" type="text" autocomplete="off" class="web-query" :placeholder="placeholder" :aria-label="placeholder"
        role="combobox" aria-autocomplete="list" aria-controls="web-suggestions" :aria-expanded="!!options.length"
        :aria-activedescendant="selected ? `web-option-${selectedIndex}` : undefined" aria-keyshortcuts="/ Control+K Meta+K"
        @input="active = true" @focus="active = true" @keydown.enter="(event) => { if (!event.isComposing && event.keyCode !== 229) submit() }"
        @keydown.down.exact="navigate($event, 1)" @keydown.up.exact="navigate($event, -1)"
        @keydown.ctrl.n.exact="navigate($event, 1)" @keydown.ctrl.p.exact="navigate($event, -1)"
        @keydown.esc="dismiss"
      >
      <button v-if="query" type="button" class="search-action clear-query" :aria-label="t('清空搜索', 'Clear search')" @click="query = ''; input?.focus()">
        <span i-carbon:close aria-hidden="true" />
      </button>
      <button type="button" class="search-action" :aria-label="submitLabel" @click="submit">
        <span i-carbon:search aria-hidden="true" />
      </button>
      <ul v-show="options.length" id="web-suggestions" class="suggestions" role="listbox" :aria-label="t('搜索建议', 'Search suggestions')">
        <li
          v-for="(item, i) in options" :id="`web-option-${i}`" :key="i" role="option" :aria-selected="i === selectedIndex"
          @mousedown.prevent @click="choose(item)"
        >
          <span>{{ item.label }}</span><small v-if="item.kind !== 'command' && item.detail">{{ item.detail }}</small>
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
.web-search:focus-within { border-color: var(--primary-c); }
.search-action { position: relative; display: grid; place-items: center; flex: 0 0 38px; height: 38px; color: inherit; border-radius: 8px; }
.provider-icon { object-fit: contain; }
.search-action:focus-visible { outline: 2px solid var(--primary-c); }
.web-query { flex: 1; min-width: 0; height: 40px; padding: 0 .625rem; background: transparent; color: inherit; font: inherit; font-size: 16px; }
.web-query::placeholder { color: var(--text-c-1); opacity: .8; }
.search-action { font-size: 19px; background: transparent; cursor: pointer; }
.search-action:hover { background: var(--site-hover-c); }
.clear-query { font-size: 15px; }
.suggestions { position: absolute; z-index: 10; inset: calc(100% + 6px) 0 auto; max-height: 36vh; overflow-y: auto; margin: 0; padding: 4px; list-style: none; border: 1px solid color-mix(in srgb, currentColor 20%, transparent); border-radius: 10px; background: var(--main-bg-c); box-shadow: 0 6px 18px #0002; }
.suggestions li { display: flex; align-items: center; justify-content: space-between; gap: .75rem; cursor: pointer; padding: 9px 12px; border-radius: 6px; font-size: 15px; line-height: 1.4; }
.suggestions li:hover, .suggestions li[aria-selected="true"] { background: var(--site-hover-c); }
.suggestions li span, .suggestions small { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.suggestions small { flex-shrink: 0; max-width: 50%; color: var(--text-c-1); }
.launcher-status { padding: .65rem .85rem; font-size: .9rem; }
</style>
