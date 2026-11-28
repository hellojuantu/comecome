<script setup lang="ts">
import draggable from 'vuedraggable'
import type { Category } from '@/types'

const modalStore = useModalStore()
const siteStore = useSiteStore()
const settingStore = useSettingStore()

function handleCateClick(cateIndex: number) {
  if (settingStore.isSetting && siteStore.cateIndex === cateIndex) {
    modalStore.showModal('update', 'cate')
  } else {
    siteStore.setCateIndex(cateIndex)
  }
}

const { draggableOptions, handleStart, handleEnd } = useDrag()

function handleDragEnd(e: any) {
  handleEnd()
  const { oldIndex, newIndex } = e
  const { cateIndex } = siteStore
  if (oldIndex === cateIndex && newIndex !== cateIndex) {
    siteStore.setCateIndex(newIndex)
  } else {
    if ((oldIndex < cateIndex && newIndex < cateIndex) ||
          (oldIndex > cateIndex && newIndex > cateIndex)) {
      return
    }

    if (oldIndex < cateIndex) {
      siteStore.setCateIndex(cateIndex - 1)
    } else if (oldIndex > cateIndex) {
      siteStore.setCateIndex(cateIndex + 1)
    }
  }
}
</script>

<template>
  <section 
    :class="{
      'nav__items': !settingStore.isSetting
    }"
    flex-center text-14 pb-16 md="text-15 pb-32" lg="text-15 pb-32">
    <draggable
      class="flex gap-x-12"
      :list="siteStore.data"
      item-key="id"
      :component-data="{
        tag: 'div',
        type: 'transition-group',
      }"
      v-bind="draggableOptions"
      @start="handleStart"
      @end="handleDragEnd"
      style="overflow: scroll; white-space: nowrap;"
    >
      <template #item="{ element: cate, index: i }: { element: Category, index: number }">
        <div
          class="dragging cate-tab"
          :class="{
            'text-$primary-light-c hover:text-$text-c': siteStore.cateIndex !== i && settingStore.isWhiteTheme && !settingStore.isSetting,
            'border-$text-c text-$text-c': siteStore.cateIndex === i && settingStore.isWhiteTheme && !settingStore.isSetting,
            'border-$primary-c text-$primary-c': siteStore.cateIndex === i && !settingStore.isWhiteTheme && !settingStore.isSetting,
            'hover:text-$primary-c': !settingStore.isWhiteTheme && !settingStore.isSetting,
            'cate-underline': !settingStore.isSetting,
            'cate-chip': settingStore.isSetting,
            'site--select': siteStore.cateIndex === i && settingStore.isSetting,
          }"
          cursor-pointer transition-color duration-300 shrink-0
          @click="handleCateClick(i)"
        >
          {{ cate.name }}
        </div>
      </template>
    </draggable>
    <button v-if="settingStore.isSetting" class="add-chip" type="button" @click="modalStore.showModal('add', 'cate')">+</button>
  </section>
</template>

<style lang="scss" scoped>
.cate-tab {
  padding: 4px 8px;
  text-align: center;
}

.cate-underline {
  border-bottom: 2px solid transparent;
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
  margin-left: 12px;
  border: 1px dashed var(--setting-border-c);
  border-radius: 4px;
  background: transparent;
  color: var(--text-c);
  font-size: 20px;
  line-height: 1;
  cursor: pointer;
}

.nav__items {
  padding-bottom: 8rem;
}
</style>
