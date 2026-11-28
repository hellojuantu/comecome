<script setup lang="ts">
import { vOnClickOutside } from '@vueuse/components'
import { searchList } from '@/utils'

const settings = useSettingStore()
const input = ref<HTMLInputElement>()
const query = ref('')
const selectedIndex = ref(-1)
const suggestions = ref<string[]>([])
const engineName = ref(settings.defaultSearchEngine)
const engine = computed(() => {
  const selected = searchList.find(item => item.enName === engineName.value)
  if (!selected)
    throw new Error(`Unknown search engine: ${engineName.value}`)
  return selected
})
const placeholder = computed(() => settings.t(`用${engine.value.name}搜索`, `Search with ${engine.value.enName}`))
const active = ref(false)
let request = 0
const displayQuery = computed({
  get: () => suggestions.value[selectedIndex.value] ?? query.value,
  set(value: string) {
    selectedIndex.value = -1
    query.value = value
  },
})

function dismissSuggestions() {
  request++
  suggestions.value = []
  selectedIndex.value = -1
}

const suggest = useDebounceFn(async (token: number, name: string, term: string) => {
  if (token !== request)
    return

  try {
    const { default: searchEngine } = await import('@/utils/search-engine')
    if (token !== request)
      return
    searchEngine.complete(name, term, (result: { wd: string; list: string[] }) => {
      if (token !== request || !settings.settings.autocomplete || !active.value || query.value.trim() !== term)
        return
      if (typeof result.wd === 'string' && result.wd.trim().toLowerCase() !== term.toLowerCase())
        return
      suggestions.value = [...new Set(result.list.filter(value => typeof value === 'string' && value.trim() !== ''))]
    })
  }
  catch {
    // A failed suggestion request leaves ordinary search available.
  }
}, 120)

watch(() => settings.defaultSearchEngine, (value) => {
  engineName.value = value
})
watch([query, engineName, active, () => settings.settings.autocomplete], () => {
  dismissSuggestions()
  const term = query.value.trim()
  if (term && active.value && settings.settings.autocomplete)
    suggest(request, engineName.value, term)
}, { flush: 'sync' })

function closeSuggestions() {
  active.value = false
  dismissSuggestions()
}

function search(value = displayQuery.value) {
  const term = value.trim()
  if (!term)
    return
  const url = new URL(engine.value.value.url)
  url.searchParams.set(engine.value.value.key, term)
  query.value = term
  closeSuggestions()
  input.value?.blur()
  if (settings.settings.openInNewTab)
    window.open(url.href, '_blank', 'noopener,noreferrer')
  else
    window.location.assign(url.href)
}

function navigateSuggestions(event: KeyboardEvent, step: number) {
  if (event.isComposing || suggestions.value.length === 0)
    return
  event.preventDefault()
  const count = suggestions.value.length + 1
  selectedIndex.value = (selectedIndex.value + 1 + step + count) % count - 1
}

function submit(event: KeyboardEvent) {
  if (!event.isComposing && event.keyCode !== 229)
    search()
}
</script>

<template>
  <div class="search-wrap">
    <div v-on-click-outside="closeSuggestions" class="web-search" role="search" @focusout="(event) => { if (!$el.contains(event.relatedTarget)) closeSuggestions() }">
      <label class="engine-picker" :title="settings.t('切换搜索引擎', 'Choose search engine')">
        <img v-if="settings.settings.iconStyle !== 'None' && engine.value.favicon" alt="" :src="engine.value.favicon" :style="settings.iconStyle">
        <span v-else class="engine-initial" aria-hidden="true">{{ engine.enName[0] }}</span>
        <select v-model="engineName" :aria-label="settings.t('搜索引擎', 'Search engine')" @change="input?.focus()">
          <option v-for="item in searchList" :key="item.enName" :value="item.enName">{{ settings.t(item.name, item.enName) }}</option>
        </select>
      </label>
      <input
        ref="input" v-model="displayQuery" type="text" autocomplete="off" class="web-query" :placeholder="placeholder" :aria-label="placeholder"
        role="combobox" aria-autocomplete="list" aria-controls="web-suggestions" :aria-expanded="suggestions.length > 0"
        :aria-activedescendant="selectedIndex < 0 ? undefined : `web-option-${selectedIndex}`"
        @focus="active = true" @input="active = true" @keydown.enter="submit"
        @keydown.down.exact="navigateSuggestions($event, 1)" @keydown.up.exact="navigateSuggestions($event, -1)"
        @keydown.ctrl.n.exact="navigateSuggestions($event, 1)" @keydown.ctrl.p.exact="navigateSuggestions($event, -1)"
        @keydown.esc="dismissSuggestions"
      >
      <button v-if="query" type="button" class="search-action clear-query" :aria-label="settings.t('清空搜索', 'Clear search')" @click="query = ''; input?.focus()">
        <span i-carbon:close aria-hidden="true" />
      </button>
      <button type="button" class="search-action" :aria-label="settings.t('搜索', 'Search')" @click="search()">
        <span i-carbon:search aria-hidden="true" />
      </button>
      <ul v-show="suggestions.length" id="web-suggestions" class="suggestions" role="listbox" :aria-label="settings.t('搜索建议', 'Search suggestions')">
        <li
          v-for="(item, i) in suggestions" :id="`web-option-${i}`" :key="item" role="option" :aria-selected="i === selectedIndex"
          @pointerdown.prevent @click="search(item)"
        >
          {{ item }}
        </li>
      </ul>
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
.suggestions li { cursor: pointer; padding: 9px 12px; border-radius: 6px; font-size: 15px; line-height: 1.4; }
.suggestions li:hover, .suggestions li[aria-selected="true"] { background: var(--site-hover-c); }
</style>
