<script setup lang="ts">
import CatalogList from './CatalogList.vue'
import type { Category } from '@/types'

const modalStore = useModalStore()
const siteStore = useSiteStore()
const settingStore = useSettingStore()
const { t } = settingStore

function categoryLabel(category: Category) {
  return settingStore.locale === 'en' ? category.enName ?? category.name : category.name
}

function handleCateClick(cateIndex: number) {
  if (settingStore.isEditingBookmarks && siteStore.cateIndex === cateIndex) {
    modalStore.showModal('update', 'cate')
  } else {
    siteStore.setCateIndex(cateIndex)
  }
}

const { draggableOptions, handleStart, handleEnd } = useDrag()

function handleDragEnd(event: { newIndex?: number }) {
  handleEnd()
  if (event.newIndex !== undefined)
    siteStore.setCateIndex(event.newIndex)
}
</script>

<template>
  <nav :aria-label="t('站点分类', 'Bookmark categories')">
    <CatalogList
      class="category-list"
      :list="siteStore.data"
      item-key="id"
      :component-data="{
        tag: 'div',
        type: 'transition-group',
      }"
      v-bind="draggableOptions"
      :delay="150"
      direction="horizontal"
      @start="handleStart"
      @end="handleDragEnd"
    >
      <template #item="{ element: cate, index: i }: { element: Category, index: number }">
        <button
          type="button"
          class="cate-tab"
          :aria-pressed="siteStore.cateIndex === i"
          :class="{
            'text-$primary-light-c hover:text-$text-c': siteStore.cateIndex !== i && settingStore.isWhiteTheme && !settingStore.isEditingBookmarks,
            'border-$text-c text-$text-c': siteStore.cateIndex === i && settingStore.isWhiteTheme && !settingStore.isEditingBookmarks,
            'border-$primary-c text-$primary-c': siteStore.cateIndex === i && !settingStore.isWhiteTheme && !settingStore.isEditingBookmarks,
            'hover:text-$primary-c': !settingStore.isWhiteTheme && !settingStore.isEditingBookmarks,
            'cate-underline': !settingStore.isEditingBookmarks,
            'cate-chip': settingStore.isEditingBookmarks,
            'site--select': siteStore.cateIndex === i && settingStore.isEditingBookmarks,
          }"
          cursor-pointer transition-color duration-300 shrink-0
          @click="handleCateClick(i)"
        >
          {{ categoryLabel(cate) }}
        </button>
      </template>
    </CatalogList>
    <button v-if="settingStore.isEditingBookmarks" class="add-chip" type="button" :aria-label="t('添加分类', 'Add category')" @click="modalStore.showModal('add', 'cate')">+</button>
  </nav>
</template>

<style lang="scss" scoped>
nav {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  margin-bottom: 17px;
  font-size: 15px;
}

.category-list {
  display: flex;
  gap: 6px;
  min-width: 0;
  padding: 2px;
  overflow-x: auto;
  scrollbar-width: none;
  white-space: nowrap;
}

.cate-tab {
  flex: 0 0 auto;
  min-height: 35px;
  padding: 4px 12px;
  border-radius: 7px;
  background: transparent;
  color: var(--text-c-1);
  font: inherit;
  text-align: center;
}

.cate-tab[aria-pressed="true"] {
  color: var(--text-c);
  background: var(--site-hover-c);
  font-weight: 600;
}

.cate-underline {
  border: 1px solid transparent;
}

.cate-chip {
  border: 1px dashed var(--setting-border-c);
  border-radius: 4px;
  padding: 6px 14px;
}

.site--select {
  background-color: var(--setting-group-bg-c);
}

.add-chip {
  width: 36px;
  height: 36px;
  flex-shrink: 0;
  border: 1px dashed var(--setting-border-c);
  border-radius: 4px;
  background: transparent;
  color: var(--text-c);
  font-size: 20px;
  line-height: 1;
  cursor: pointer;
}


</style>
