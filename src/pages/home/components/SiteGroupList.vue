<script setup lang="ts">
import CatalogList from './CatalogList.vue'
import Favicon from './Favicon.vue'
import type { Group, Site } from '@/types'
import { isSiteInCatalogSource, SITES_PER_GROUP } from '@/domain/catalog'
import { PREVIEW_GROUPS } from '@/domain/preset'

const modalStore = useModalStore()
const siteStore = useSiteStore()
const settingStore = useSettingStore()

const { t } = settingStore

function groupLabel(group: Group) {
  return settingStore.locale === 'en' ? group.enName ?? group.name : group.name
}

function handleSiteClick(groupIndex: number, siteIndex: number) {
  if (settingStore.isEditingBookmarks)
    modalStore.showModal('update', 'site', groupIndex, siteIndex)
}

const addGroupVisible = computed(() => settingStore.isEditingBookmarks && siteStore.data.length > 0)
const { draggableOptions, handleStart, handleEnd } = useDrag()

const showMore = ref(false)
const groups = computed(() => {
  const current = siteStore.currentCateData.groupList
  return settingStore.isEditingBookmarks || showMore.value ? current : current.slice(0, PREVIEW_GROUPS)
})
function siteIsVisible(site: Site) {
  return isSiteInCatalogSource(site, settingStore.catalogSource)
}

function visibleSiteCount(group: Group) {
  return group.siteList.filter(siteIsVisible).length
}

const hasMore = computed(() => !settingStore.isEditingBookmarks && siteStore.currentCateData.groupList.length > PREVIEW_GROUPS)
watch(() => siteStore.cateIndex, () => { showMore.value = false })
</script>

<template>
  <section class="site-board">
    <CatalogList
      :list="groups"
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
        <div
          v-show="!group.siteList.length || visibleSiteCount(group) > 0"
          :class="{
            'group__header--line': groups.length !== i + 1
          }"
          class="group-row">
          <div class="group__header--all">
            <button
              v-if="settingStore.isEditingBookmarks"
              class="group__handle"
              :class="{
                'group__header--setting': settingStore.isEditingBookmarks && settingStore.isWhiteTheme,
                'group__header--setting--colorful': !settingStore.isWhiteTheme,
              }"
              type="button"
              @click="modalStore.showModal('update', 'group', i)"
            >
              {{ groupLabel(group) }}
            </button>
            <span v-else :title="groupLabel(group)">{{ groupLabel(group) }}</span>
          </div>
          <div flex class="group__content--all">
            <CatalogList
              :list="group.siteList"
              class="site-grid"
              item-key="id"
              group="site"
              handle=".site__handle"
              drag-class="dragging"
              :component-data="{
                tag: 'div',
                type: 'transition-group',
              }"
              v-bind="draggableOptions"
              @start="handleStart"
              @end="handleEnd"
            >
              <template #item="{ element: site, index }: { element: Site, index: number }">
                <div v-show="siteIsVisible(site)" min-w-0>
                  <component
                    :is="settingStore.isEditingBookmarks ? 'button' : 'a'"
                    class="site__handle site-link"
                    :class="{ 'site--setting': settingStore.isEditingBookmarks }"
                    :type="settingStore.isEditingBookmarks ? 'button' : undefined"
                    :href="settingStore.isEditingBookmarks ? undefined : site.url"
                    :target="settingStore.isEditingBookmarks ? undefined : settingStore.settings.openInNewTab ? '_blank' : '_self'"
                    :rel="settingStore.isEditingBookmarks ? undefined : 'noopener noreferrer'"
                    :title="site.name"
                    @click="handleSiteClick(i, index)"
                  >
                    <Favicon
                      v-if="settingStore.settings.iconStyle !== 'None'"
                      class="shrink-0"
                      :site="site"
                    />
                    <span class="site-name">{{ site.name }}</span>
                  </component>
                </div>
              </template>
              <template #footer>
                <div v-if="!settingStore.isDragging && settingStore.isEditingBookmarks && visibleSiteCount(group) < SITES_PER_GROUP" class="add-slot">
                  <button class="add-chip" type="button" :aria-label="t('添加站点', 'Add bookmark')" @click="modalStore.showModal('add', 'site', i)">+</button>
                </div>
              </template>
            </CatalogList>
          </div>
        </div>
      </template>
    </CatalogList>
    <button
      v-if="hasMore"
      type="button"
      class="more-groups"
      :aria-expanded="showMore"
      :aria-label="showMore ? t('收起分组', 'Fewer groups') : t('更多分组', 'More groups')"
      @click="showMore = !showMore"
    >
      {{ showMore ? t('收起', 'Less') : t('更多', 'More') }}
    </button>
    <div v-if="addGroupVisible" class="add-group">
      <button class="add-chip" type="button" :aria-label="t('添加分组', 'Add group')" @click="modalStore.showModal('add', 'group')">+</button>
    </div>
  </section>
</template>

<style scoped>
.site-board {
  width: min(100%, 1050px);
  margin: 0 auto;
}

.group-row {
  display: grid;
  grid-template-columns: minmax(90px, 12%) minmax(0, 1fr);
  align-items: start;
  min-width: 0;
}

.group__header--all {
  min-width: 0;
  padding: 8px 10px 8px 0;
  font-size: 14px;
  font-weight: 600;
  line-height: 20px;
  color: var(--text-c-1);
  overflow-wrap: anywhere;
}

.group__header--setting,
.group__header--setting--colorful {
  padding: 3px 7px;
  margin: -3px 0;
  border-radius: 5px;
  background: var(--setting-group-bg-c);
  color: var(--text-c);
  font: inherit;
  cursor: pointer;
}

.group__header--setting--colorful {
  color: var(--primary-c);
}

.group__content--all {
  min-width: 0;
}

.site-grid {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 4px 8px;
  width: 100%;
}

.site-link {
  display: flex;
  align-items: center;
  width: 100%;
  min-width: 0;
  min-height: 36px;
  gap: 7px;
  padding: 6px 4px;
  border: 1px solid transparent;
  border-radius: 5px;
  background: transparent;
  color: var(--text-c);
  font: inherit;
  font-size: 15px;
  line-height: 20px;
  text-align: left;
  cursor: pointer;
}

.site-link:hover,
.site-link:focus-visible {
  background: var(--site-hover-c);
}

.site--setting {
  border: 1px dashed var(--setting-border-c);
}

.site-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  mask-image: linear-gradient(to right, #000 calc(100% - 10px), transparent);
}

.group__header--line {
  margin-bottom: 16px;
}

.add-slot {
  display: flex;
  align-items: center;
}

.more-groups {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 34px;
  margin: 4px auto 0;
  padding: 0 8px;
  border-radius: 4px;
  background: transparent;
  color: var(--text-c-1);
  font: inherit;
  font-size: 13px;
  cursor: pointer;
}

.more-groups::before,
.more-groups::after {
  width: 12px;
  height: 1px;
  background: currentColor;
  opacity: .25;
  content: '';
}

.more-groups:hover,
.more-groups:focus-visible {
  color: var(--text-c);
}

.add-group {
  margin-top: 8px;
}

.add-chip {
  width: 36px;
  height: 36px;
  border: 1px dashed var(--setting-border-c);
  border-radius: 5px;
  background: transparent;
  color: var(--text-c);
  font-size: 20px;
  line-height: 1;
  cursor: pointer;
}

@media (max-width: 1023px) {
  .site-grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}

@media (max-width: 700px) {
  .group-row {
    grid-template-columns: minmax(44px, 16%) minmax(0, 1fr);
    align-items: center;
  }

  .group__header--all {
    padding: 0 4px 0 0;
    overflow: hidden;
    font-size: 13px;
    white-space: nowrap;
  }

  .group__header--all button {
    max-width: 100%;
    overflow: hidden;
  }

  .site-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    column-gap: 3px;
  }

  .site-link {
    gap: 5px;
    padding-inline: 5px;
    font-size: 14px;
  }
}
</style>
