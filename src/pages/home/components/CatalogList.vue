<script lang="ts">
import type { PropType } from 'vue'
import { Fragment, defineAsyncComponent, defineComponent, h, toRaw } from 'vue'
import { useSettingStore } from '@/stores/setting'

const EditableList = defineAsyncComponent(() => import('vuedraggable'))

export default defineComponent({
  inheritAttrs: false,
  props: {
    list: {
      type: Array as PropType<object[]>,
      required: true,
    },
  },
  setup(props, { attrs, slots }) {
    const settingStore = useSettingStore()
    const renderKeys = new WeakMap<object, number>()
    let nextKey = 0

    function getItemKey(element: object) {
      const item = toRaw(element)
      const existing = renderKeys.get(item)
      if (existing !== undefined)
        return existing

      const key = nextKey++
      renderKeys.set(item, key)
      return key
    }

    return () => {
      const renderItem = slots.item
      if (!renderItem)
        throw new Error('CatalogList requires an item slot')

      return settingStore.isEditingBookmarks
        ? h(EditableList, { ...attrs, list: props.list, itemKey: getItemKey }, slots)
        : h('div', { class: attrs.class, style: attrs.style }, props.list.map((element, index) =>
          h(Fragment, { key: getItemKey(element) }, renderItem({ element, index }))))
    }
  },
})
</script>
