<script setup lang="ts">
import { vOnClickOutside } from '@vueuse/components'
import type { Search } from '@/types'
import { getFaviconUrl, searchList } from '@/utils'
import searchEngine from '@/utils/search-engine';

const settingStore = useSettingStore()

const keyword = ref('')

const currentIndex = ref(0)

const showKeyDownSel = ref(false)

const noticeKeyList = ref<string[]>([])

const selectedIndex = ref(0)

function initCurrentIndex() {
  const index = searchList.findIndex(search => search.enName === settingStore.settings.search)
  currentIndex.value = index >= 0 ? index : 0
}

watch(() => settingStore.settings.search, () => {
  initCurrentIndex()
}, { immediate: true })

function search() {
  if (!keyword.value.trim()) {
    return
  }
  const currentSearch = searchList[currentIndex.value]
  window.open(`${currentSearch.value.url}?${currentSearch.value.key}=${encodeURIComponent(keyword.value)}`)
  clearNoticeKey()
  searchInputRef.value?.blur()
}

function _getFavicon(search: Search) {
  return search.favicon || getFaviconUrl(search.url)
}

function changeSearch(i: number) {
  currentIndex.value = i
  toggleSelection()
}

const selectionVisible = ref(false)

// Don't use 'useClickOutside' because it will still trigger the click event when the selection is closed
function toggleSelection() {
  selectionVisible.value = !selectionVisible.value
}

const { iconStyle } = useIconStyle()

const searchInputRef = ref<HTMLInputElement>()

function handleCloseClick() {
  keyword.value = ''
  searchInputRef.value?.focus()
}

function handleKeyDown(e: KeyboardEvent) {
  // const target = keyword.value.match(/^#[a-z]+/)
  // if (target && e.key === 'Tab') {
  //   e.preventDefault()
  //   const s = target[0].replace('#', '')
  //   const index = searchList.findIndex(item => item.value.s === s)
  //   if (index === -1) {
  //     return
  //   }
  //   currentIndex.value = index
  //   keyword.value = ''
  // }
}

function handleInput(e: Event) {
  if (!keyword.value.trim()) {
    clearNoticeKey()
    return
  }
  showKeyDownSel.value = true
  selectedIndex.value = 0
  requestEngApi()
}

interface Params {
  eng: string,
  list: string[];
  wd: string,
}

const requestEngApi = useDebounceFn(() => {
  const curSearch = searchList[currentIndex.value]
  searchEngine.complete(curSearch.enName, keyword.value, (params: Params) => {
    // console.log("params", params.list)
    if (keyword.value.trim().length === 0) {
      return
    }
    noticeKeyList.value.splice(0, noticeKeyList.value.length || 0)
    noticeKeyList.value.push(keyword.value, ...params.list)
  })
}, 100)

function jumpSearch(i: number) {
  keyword.value = noticeKeyList.value[i]
  search()
}

function clearNoticeKey() {
  showKeyDownSel.value = false
  noticeKeyList.value.splice(0, noticeKeyList.value.length || 0)
  selectedIndex.value = 0
  noticeKeyList.value.push(keyword.value)
}

function keyNext(e: Event) {
  e.preventDefault()
  selectedIndex.value = (selectedIndex.value + 1) % noticeKeyList.value.length || 0
  keyword.value = noticeKeyList.value[selectedIndex.value]
  // console.log("keyNext", selectedIndex.value)
}

function keyPrev(e: Event) {
  e.preventDefault()
  selectedIndex.value = (selectedIndex.value - 1 + noticeKeyList.value.length) % noticeKeyList.value.length || 0
  keyword.value = noticeKeyList.value[selectedIndex.value]
  // console.log("keyPrev", selectedIndex.value)
}

function handleKeyRecomend(e: Event) {
  let clickedInput = e.target == searchInputRef.value
  if (clickedInput) {
    return
  }
  clearNoticeKey()
}

function handleHover(i: number) {
  selectedIndex.value = i
}

function handleLeave() {
  selectedIndex.value = 0
}

function handleFocus(e: Event) {
  handleInput(new Event('input'))
}

function setActive(i: number) {
  selectedIndex.value = i
}

function setInactive(i: number) {
  selectedIndex.value = 0
}
</script>

<template>
  <div my-32 flex-center>
    <div flex bg-gray-200 h-44 class="search" dark="bg-18181a" style="position: relative;">
      <div @mouseleave="handleLeave()" v-show="showKeyDownSel" v-on-click-outside="handleKeyRecomend" absolute z-9 class="search-sel" style="top: 100%; width: 100%; height: 10rem;">
        <!-- keys recommend -->
        <div z-9 bg-fff l-0 t-100p dark="border-grey-8 bg-18181a">
          <div v-for="(item, i) in noticeKeyList.slice(1)" :key="i + 1" text-14 md="text-15" lg="text-15" p-5
            @mouseover="handleHover(i + 1)"
            @click="jumpSearch(i + 1)"
            @touchstart="setActive(i + 1)"
            @touchend="setInactive(i + 1)"
            :class="{ 'bg-$site-hover-c': i + 1 === selectedIndex }">
            <div flex-left gap-x-8 style="margin: 0.75rem; margin-left: 2rem;">
              <div>{{ item }}</div>
            </div>
          </div>
        </div>
      </div>
      <div v-on-click-outside="() => selectionVisible = false" relative flex-center w-44 class="search-sel">
        <div class="search-img" style="width: inherit; height: inherit;" @click="toggleSelection">
          <img decoding="async" loading=lazy :src="_getFavicon(searchList[currentIndex].value)" :style="iconStyle" cursor-pointer circle h-26 w-26
            style="opacity: 0.8;filter: saturate(64%);margin: auto;position: relative;top: 50%;transform: translateY(-50%);">
        </div>
        <!-- Search engine selector -->
        <div v-show="selectionVisible" absolute z-9 border-2 bg-fff l-0 t-100p w-200
          dark="border-black-20 bg-$dark-main-bg-c">
          <div v-for="(item, i) in searchList" :key="i" flex cursor-pointer items-center justify-between text-14 md="text-15" lg="text-15" p-5
            hover="bg-$site-hover-c" @click="changeSearch(i)">
            <div flex-center gap-x-8 style="margin: 0.75rem; margin-left: 2rem;">
              <img decoding="async" loading=lazy :src="_getFavicon(item.value)" :style="iconStyle" circle h-20 w-20>
              <div>{{ item.name }}</div>
            </div>
            <div v-if="currentIndex === i" i-carbon:checkmark text-18 />
          </div>
        </div>
      </div>
      <div flex items-center w-320>
        <input ref="searchInputRef" v-model="keyword" h-full w-full bg-inherit op-80 text="15 text-$text-c-1"
          dark="text-$text-dark-c-1"
          @keydown.enter="search"
          @keydown="handleKeyDown"
          @input="handleInput"
          @focus="handleFocus"
          @keydown.down.exact="keyNext"
          @keydown.up.exact="keyPrev"
          @keydown.ctrl.n.exact="keyNext"
          @keydown.ctrl.p.exact="keyPrev">
      </div>
      <div v-if="keyword?.length > 0" flex-center w-44>
        <div hover="op-80" i-carbon:close mx-0 h-18 w-18 cursor-pointer op-40 transition duration-300 @click="handleCloseClick" />
      </div>
      <div v-if="keyword?.length == 0" flex-center w-44 cursor-pointer class="search-img" @click="search">
        <svg viewBox="0 0 32 32" h-18 w-18 aria-hidden="true" style="color: var(--primary-c); opacity: 0.8;">
          <path fill="currentColor" d="m29 27.586l-7.552-7.552a11.018 11.018 0 1 0-1.414 1.414L27.586 29ZM4 13a9 9 0 1 1 9 9a9.01 9.01 0 0 1-9-9Z" />
        </svg>
      </div>
    </div>
  </div>
</template>
