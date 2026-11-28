<script lang="ts">
import type { PropType } from 'vue'
import { Fragment, defineAsyncComponent, defineComponent, h } from 'vue'
import { useSettingStore } from '@/stores/setting'

const EditableList = defineAsyncComponent(() => import('vuedraggable'))

export default defineComponent({
  inheritAttrs: false,
  props: {
    list: {
      type: Array as PropType<{ id: number }[]>,
      required: true,
    },
  },
  setup(props, { attrs, slots }) {
    const settingStore = useSettingStore()

    return () => {
      const renderItem = slots.item
      if (!renderItem)
        throw new Error('CatalogList requires an item slot')

      return settingStore.isEditingBookmarks
        ? h(EditableList, { ...attrs, list: props.list }, slots)
        : h('div', { class: attrs.class, style: attrs.style }, props.list.map((element, index) =>
          h(Fragment, { key: element.id }, renderItem({ element, index }))))
    }
  },
})
</script>
