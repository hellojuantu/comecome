<script setup lang="ts">
import draggable from 'vuedraggable'
import Favicon from './Favicon.vue'
import type { Group, Site } from '@/types'

const modalStore = useModalStore()
const siteStore = useSiteStore()
const settingStore = useSettingStore()

function handleSiteClick(url: string, groupIndex: number, siteIndex: number, e: Event) {
  if (settingStore.isSetting) {
    e.preventDefault()
    modalStore.showModal('update', 'site', groupIndex, siteIndex)
  }
}

function handleGroupClick(groupIndex: number) {
  if (settingStore.isSetting) {
    modalStore.showModal('update', 'group', groupIndex)
  }
}

const addGroupVisible = computed(() => settingStore.isSetting && siteStore.data.length > 0)
const { draggableOptions, handleStart, handleEnd } = useDrag()
const renderStore = useRenderStore()
</script>

<template>
  <section :key="renderStore.siteGroupListKey" class="site-board">
    <draggable
      :list="siteStore.data[siteStore.cateIndex].groupList"
      item-key="id"
      handle=".group__handle"
      drag-class="dragging"
      :component-data="{
        tag: 'div',
        type: 'transition-group',
      }"
      v-bind="draggableOptions"
      @start="handleStart"
      @end="handleEnd"
    >
      <template #item="{ element: group, index: i }: { element: Group, index: number }">
        <div :class="{
            'group__header--line': siteStore.data[siteStore.cateIndex].groupList.length !== i + 1
          }"
          class="group-row">
          <!-- Group header -->
          <div class="group__header--all" grid justify-start>
            <span class="group__handle" @click="handleGroupClick(i)" :class="{
                'cursor-pointer': settingStore.isSetting,
                'group__header--setting': settingStore.isSetting && settingStore.isWhiteTheme,
                'group__header--setting--colorful': settingStore.isSetting && !settingStore.isWhiteTheme,
              }" shrink-0 whitespace-nowrap text-16 op-80 overflow-hidden>
              {{ group.name }}
            </span>
          </div>
          <!-- Group content -->
          <div flex class="group__content--all">
            <draggable
              :list="siteStore.data[siteStore.cateIndex].groupList[i].siteList"
              item-key="id"
              group="site"
              handle=".site__handle"
              drag-class="dragging"
              :component-data="{
                tag: 'div',
                type: 'transition-group',
                class: 'site-grid',
              }"
              v-bind="draggableOptions"
              @start="handleStart"
              @end="handleEnd"
              style="flex: 0 0 100%;"
            >
              <template #item="{ element: site, index }: { element: Site, index: number }">
                <div min-w-0>
                  <a
                    class="site__handle site-link"
                    :class="{ 'site--setting': settingStore.isSetting, 'hover:bg-$site-hover-c': !settingStore.isDragging }"
                    :href="site.url" target="_blank"
                    inline-flex cursor-pointer items-center max-w-full
                    @click="e => handleSiteClick(site.url, i, index, e)"
                  >
                    <Favicon class="shrink-0" :site="site" :site-index="index" :group-index="i" />
                    <span class="site-name" :class="{ 'site-name--clip': settingStore.isSetting }">{{ site.name }}</span>
                  </a>
                </div>
              </template>
              <template #footer>
                <div v-if="!settingStore.isDragging && settingStore.isSetting && siteStore.data[siteStore.cateIndex].groupList[i].siteList.length < 6" class="add-slot">
                  <button class="add-chip" type="button" @click="modalStore.showModal('add', 'site', i)">+</button>
                </div>
              </template>
            </draggable>
          </div>
        </div>
      </template>
    </draggable>
    <!-- Add group button -->
    <div v-if="addGroupVisible" class="add-group">
      <button class="add-chip" type="button" @click="modalStore.showModal('add', 'group')">+</button>
    </div>
  </section>
</template>

<style lang="scss" scoped>
.site--setting {
  width: 100%;
  box-sizing: border-box;
  border: 1px dashed var(--setting-border-c);
  border-radius: 4px;
  padding: 6px 8px;
  gap: 8px;
}

.group__header--setting {
  background-color: var(--setting-group-bg-c);
  color: var(--text-c);
  margin: 0 2px;
  padding: 4px;
  border-radius: 2px;
}

.group__header--setting--colorful {
  background-color: var(--setting-group-bg-c);
  color: var(--primary-c);
  margin: 0 2px;
  padding: 4px;
  border-radius: 2px;
}

.group-row {
  display: flex;
  align-items: center;
  max-width: 100%;
  min-width: 0;
}

.group__header--all {
  display: flex;
  align-items: center;
  justify-content: flex-start;
  flex: 0 0 10%;
  max-width: 10%;
  min-width: 0;
  overflow: hidden;
}

.site--setting:hover {
  background-color: var(--site-hover-c);
}

.group__content--all {
  flex: 0 0 90%;
  max-width: 90%;
  min-width: 0;
}

.site-grid {
  display: flex;
  flex-wrap: wrap;
  width: 100%;
  min-width: 0;
}

.site-grid > * {
  flex: 0 0 16.6667%;
  max-width: 16.6667%;
  min-width: 0;
  box-sizing: border-box;
  padding: 4px 6px;
}

.site-name {
  white-space: nowrap;
}

.site-name--clip {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}

.add-slot {
  display: flex;
  align-items: center;
  min-height: 36px;
}

.add-group {
  margin-top: 8px;
}

.add-chip {
  width: 36px;
  height: 36px;
  border: 1px dashed var(--setting-border-c);
  border-radius: 4px;
  background: transparent;
  color: var(--text-c);
  font-size: 20px;
  line-height: 1;
  cursor: pointer;
}

.site-board {
  width: 1050px;
  max-width: 100%;
  margin: 0 auto;
}

.site-link {
  gap: 8px;
  padding: 8px 0;
  font-size: 16px;
  line-height: 20px;
}

.group__header--line {
  margin-bottom: 16px;
}

@media screen and (max-width: 767px) {
  .group__header--all {
    max-width: 15%;
    flex: 0 0 15%;
  }

  .group__content--all {
    flex: 0 0 85%;
    max-width: 85%;
  }

  .group__header--line {
    margin-bottom: 12px;
  }
}
</style>
