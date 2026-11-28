<script setup lang="ts">
import { useMessage } from 'naive-ui'
import { mergeCatalog } from '@/domain/catalog'
import { copyPreset } from '@/domain/preset'
import type { Language, Settings } from '@/types'
import SettingSelection from './SettingSelection.vue'

const props = defineProps<{ modelValue: Settings['catalogSource'], language: Language }>()
const emit = defineEmits<{ (event: 'update:modelValue', value: Settings['catalogSource']): void }>()

const settingStore = useSettingStore()
const message = useMessage()
const siteStore = useSiteStore()
const { t } = settingStore
const catalog = copyPreset().data
const sources = computed(() => [
  { label: t('跟随界面语言', 'Match display language'), value: 'language' },
  { label: t('中国大陆', 'Mainland China'), value: 'mainland' },
  { label: t('国际', 'Global'), value: 'global' },
  { label: t('全部站点', 'All sites'), value: 'all' },
])
const additions = computed(() => mergeCatalog(siteStore.data, catalog,
  settingStore.resolveCatalogSource(props.modelValue, props.language)))

function setSource(source: string) {
  if (source === 'language' || source === 'mainland' || source === 'global' || source === 'all')
    emit('update:modelValue', source)
}

function addCatalog() {
  if (!additions.value.added)
    return

  const { data, added } = additions.value
  siteStore.setData(data)
  message.success(t(`已添加 ${added} 个站点`, `Added ${added} bookmarks`))
}
</script>

<template>
  <section class="catalog-settings" aria-labelledby="catalog-settings-heading">
    <div>
      <h3 id="catalog-settings-heading">{{ t('站点目录', 'Bookmark catalog') }}</h3>
      <p>{{ t('选择首页显示的内置目录。你添加的书签始终可见。', 'Choose which built-in sites to show. Your own bookmarks stay visible.') }}</p>
    </div>
    <div class="catalog-actions">
      <SettingSelection
        :model-value="modelValue"
        :title="t('目录来源', 'Catalog source')"
        :options="sources"
        @update:model-value="setSource"
      />
      <n-button v-if="additions.added" @click="addCatalog">
        {{ t(`添加 ${additions.added} 个站点`, `Add ${additions.added} bookmarks`) }}
      </n-button>
    </div>
  </section>
</template>

<style scoped>
.catalog-settings {
  display: grid;
  gap: 12px;
}

h3, p {
  margin: 0;
}

h3 {
  font-size: 16px;
  line-height: 1.5;
}

p {
  margin-top: 4px;
  font-size: 14px;
  line-height: 1.5;
  color: var(--text-c-1);
}

.catalog-actions {
  display: grid;
  justify-items: start;
  gap: 8px;
}

.catalog-actions > :first-child {
  width: 100%;
}
</style>
