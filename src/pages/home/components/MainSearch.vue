<script setup lang="ts">
import { vOnClickOutside } from '@vueuse/components'
import { searchBookmarks } from '@/domain/bookmark-search'
import { chatTools, engineAction, parseLauncherQuery, recommendedTools, toolAction } from '@/domain/search-launcher'
import { searchList } from '@/utils'

const settings = useSettingStore()
const sites = useSiteStore()
const { t } = settings
const input = ref<HTMLInputElement>()
const query = ref('')
const active = ref(false)
const selectedIndex = ref(-1)
const suggestions = ref<string[]>([])
const engineName = ref(settings.defaultSearchEngine)
const engine = computed(() => {
  const selected = searchList.find(item => item.enName === engineName.value)
  if (!selected)
    throw new Error(`Unknown search engine: ${engineName.value}`)
  return selected
})
const placeholder = computed(() => t(`用${engine.value.name}搜索`, `Search with ${engine.value.enName}`))
const parsed = computed(() => parseLauncherQuery(query.value))
const bookmarks = computed(() => {
  const search = parsed.value
  if (search.kind === 'choices' || (search.kind === 'command' && search.command !== 'bookmarks') || !search.term)
    return []
  return searchBookmarks(sites.customCatalog ?? sites.visibleData, search.term, settings.locale)
})

type Action = ReturnType<typeof toolAction>
type Option = { label: string; detail: string } & (
  | { kind: 'action'; action: Action }
  | { kind: 'command'; prefix: string }
  | { kind: 'suggestion'; term: string }
)
function actionOption(action: Action): Option {
  const detail = action.kind === 'copy'
    ? t('复制提示词', 'Copy prompt')
    : t('搜索', 'Search')
  return { kind: 'action', action, label: action.label, detail }
}

const options = computed<Option[]>(() => {
  if (!active.value)
    return []
  if (!query.value.trim()) {
    return Object.values(chatTools).map(tool => ({
      kind: 'action',
      label: tool.label,
      detail: '',
      action: { kind: 'open', ...tool },
    }))
  }
  const search = parsed.value
  if (search.kind === 'choices')
    return search.commands.map(name => ({ kind: 'command', prefix: `@${name} `, label: `@${name}`, detail: '' }))
  const local = bookmarks.value.map(({ site, category, group }): Option => ({
    kind: 'action',
    action: { kind: 'open', label: settings.bookmarkLabel(site), url: site.url },
    label: settings.bookmarkLabel(site),
    detail: `${settings.bookmarkLabel(category)} · ${settings.bookmarkLabel(group)}`,
  }))
  if (search.kind === 'command') {
    if (!search.term)
      return []
    return search.command === 'bookmarks' ? local : [actionOption(toolAction(search.command, search.term, searchList))]
  }
  if (search.intent === 'bookmarks')
    return local

  const tools = recommendedTools(search.intent).map(tool => actionOption(toolAction(tool, search.term, searchList)))
  const web = actionOption(engineAction(engine.value.value, search.term))
  const remote = suggestions.value.map((term): Option => ({ kind: 'suggestion', term, label: term, detail: '' }))
  return [...tools, web, ...local, ...remote]
})
const selected = computed(() => options.value[selectedIndex.value])
const displayQuery = computed({
  get: () => selected.value?.kind === 'suggestion' ? selected.value.term : query.value,
  set(value: string) {
    selectedIndex.value = -1
    query.value = value
    active.value = true
  },
})

const copyStatus = ref<'failed' | Extract<Action, { kind: 'copy' }>>()
const hint = computed(() => {
  if (copyStatus.value === 'failed')
    return t('无法复制，请手动复制搜索框里的文字。', 'Couldn’t copy. Select and copy the text in the search box.')
  if (!active.value || !query.value.trim() || options.value.length)
    return ''
  const search = parsed.value
  if (search.kind === 'choices')
    return t('没有这个指令。输入 @ 查看指令。', 'Unknown command. Type @ to see commands.')
  if (search.kind === 'command' && !search.term)
    return t(`在 @${search.command} 后输入关键词。`, `Type your query after @${search.command}.`)
  return t('没有找到匹配的书签。', 'No matching bookmarks.')
})

let request = 0
const suggest = useDebounceFn(async (token: number, name: string, term: string) => {
  if (token !== request)
    return
  try {
    const { default: searchEngine } = await import('@/utils/search-engine')
    if (token !== request)
      return
    searchEngine.complete(name, term, (result: { wd: string; list: string[] }) => {
      if (token !== request || !Array.isArray(result.list))
        return
      if (typeof result.wd === 'string' && result.wd.trim().toLowerCase() !== term.toLowerCase())
        return
      suggestions.value = [...new Set(result.list.filter(value => typeof value === 'string' && value.trim() !== ''))]
    })
  }
  catch {
    // Local results and ordinary search still work when the suggestion service is unavailable.
  }
}, 120)

watch(() => settings.defaultSearchEngine, value => engineName.value = value)
watchEffect(() => {
  const token = ++request
  suggestions.value = []
  selectedIndex.value = -1
  const search = parsed.value
  if (active.value && settings.settings.autocomplete && search.kind === 'text' && search.intent === 'web' && search.term && !bookmarks.value.length)
    suggest(token, engineName.value, search.term)
}, { flush: 'sync' })

let copyAttempt = 0
function clearFeedback() {
  copyAttempt++
  copyStatus.value = undefined
}
watch(query, clearFeedback, { flush: 'sync' })

function dismiss() {
  active.value = false
  clearFeedback()
}
function open(url: string) {
  dismiss()
  input.value?.blur()
  if (settings.settings.openInNewTab)
    window.open(url, '_blank', 'noopener,noreferrer')
  else
    window.location.assign(url)
}

async function run(action: Action) {
  if (action.kind === 'open') {
    open(action.url)
    return
  }
  dismiss()
  const attempt = copyAttempt
  try {
    await navigator.clipboard.writeText(action.text)
    if (attempt === copyAttempt)
      copyStatus.value = action
  }
  catch {
    if (attempt === copyAttempt)
      copyStatus.value = 'failed'
  }
}

function choose(option: Option) {
  if (option.kind === 'command') {
    query.value = option.prefix
    input.value?.focus()
  }
  else if (option.kind === 'suggestion') {
    query.value = option.term
    run(engineAction(engine.value.value, option.term))
  }
  else {
    run(option.action)
  }
}

function submit() {
  if (selected.value) {
    choose(selected.value)
    return
  }
  const search = parsed.value
  if (search.kind === 'choices') {
    active.value = true
    return
  }
  if (!search.term)
    return
  if ((search.kind === 'command' && search.command === 'bookmarks') || (search.kind === 'text' && search.intent === 'bookmarks')) {
    active.value = true
    const first = options.value[0]
    if (first)
      choose(first)
  }
  else if (search.kind === 'command' && search.command !== 'bookmarks') {
    run(toolAction(search.command, search.term, searchList))
  }
  else {
    run(engineAction(engine.value.value, search.term))
  }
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
    input.value?.focus()
  }
})
</script>

<template>
  <div class="search-wrap">
    <div v-on-click-outside="dismiss" class="web-search" role="search" @focusout="(event) => { if (!$el.contains(event.relatedTarget)) dismiss() }">
      <label class="engine-picker" :title="t('切换搜索引擎', 'Choose search engine')">
        <img v-if="settings.settings.iconStyle !== 'None' && engine.value.favicon" alt="" :src="engine.value.favicon" :style="settings.iconStyle">
        <span v-else class="engine-initial" aria-hidden="true">{{ engine.enName[0] }}</span>
        <select v-model="engineName" :aria-label="t('搜索引擎', 'Search engine')" @change="input?.focus()">
          <option v-for="item in searchList" :key="item.enName" :value="item.enName">{{ t(item.name, item.enName) }}</option>
        </select>
      </label>
      <input
        ref="input" v-model="displayQuery" type="text" autocomplete="off" class="web-query" :placeholder="placeholder" :aria-label="placeholder"
        role="combobox" aria-autocomplete="list" aria-controls="web-suggestions" :aria-expanded="!!options.length"
        :aria-activedescendant="selected ? `web-option-${selectedIndex}` : undefined" aria-keyshortcuts="/ Control+K Meta+K"
        @focus="active = true" @keydown.enter="(event) => { if (!event.isComposing && event.keyCode !== 229) submit() }"
        @keydown.down.exact="navigate($event, 1)" @keydown.up.exact="navigate($event, -1)"
        @keydown.ctrl.n.exact="navigate($event, 1)" @keydown.ctrl.p.exact="navigate($event, -1)"
        @keydown.esc="dismiss"
      >
      <button v-if="query" type="button" class="search-action clear-query" :aria-label="t('清空搜索', 'Clear search')" @click="query = ''; input?.focus()">
        <span i-carbon:close aria-hidden="true" />
      </button>
      <button type="button" class="search-action" :aria-label="t('搜索', 'Search')" @click="submit">
        <span i-carbon:search aria-hidden="true" />
      </button>
      <ul v-show="options.length" id="web-suggestions" class="suggestions" role="listbox" :aria-label="t('搜索建议', 'Search suggestions')">
        <li
          v-for="(item, i) in options" :id="`web-option-${i}`" :key="i" role="option" :aria-selected="i === selectedIndex"
          @mousedown.prevent @click="choose(item)"
        >
          <span>{{ item.label }}</span><small v-if="item.detail">{{ item.detail }}</small>
        </li>
      </ul>
      <div v-if="hint || (copyStatus && copyStatus !== 'failed')" class="suggestions launcher-status" role="status">
        <template v-if="copyStatus && copyStatus !== 'failed'">
          {{ t('提示词已复制。', 'Prompt copied.') }}
          <a :href="copyStatus.url" :target="settings.settings.openInNewTab ? '_blank' : '_self'" rel="noopener noreferrer">{{ t(`打开 ${copyStatus.label}`, `Open ${copyStatus.label}`) }}</a>
        </template>
        <template v-else>
          {{ hint }}
        </template>
      </div>
    </div>
  </div>
</template>

<style scoped>
.search-wrap { display: flex; justify-content: center; margin: 26px auto; }
.web-search { position: relative; display: flex; align-items: center; width: min(100%, 460px); min-height: 48px; padding: 2px 6px; border: 1px solid color-mix(in srgb, currentColor 19%, transparent); border-radius: 14px; background: var(--main-bg-c); color: var(--text-c); }
.web-search:focus-within { border-color: var(--primary-c); }
.engine-picker, .search-action { position: relative; display: grid; place-items: center; flex: 0 0 38px; height: 38px; color: inherit; border-radius: 8px; }
.engine-picker img { width: 22px; height: 22px; object-fit: contain; }
.engine-initial { font-size: 17px; font-weight: 700; }
.engine-picker select { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; }
.engine-picker:focus-within, .search-action:focus-visible { outline: 2px solid var(--primary-c); }
.web-query { flex: 1; min-width: 0; height: 40px; padding: 0 8px; background: transparent; color: inherit; font: inherit; font-size: 16px; }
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
.launcher-status a { color: inherit; text-decoration: underline; }
</style>
