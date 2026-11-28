<script lang="ts">
import type { PropType } from 'vue'
import { Fragment, defineAsyncComponent, defineComponent, h } from 'vue'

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

    return () => settingStore.isEditingBookmarks
      ? h(EditableList, { ...attrs, list: props.list }, slots)
      : h('div', { class: attrs.class, style: attrs.style }, props.list.map((element, index) =>
        h(Fragment, { key: element.id }, slots.item?.({ element, index }) ?? [])))
  },
})
</script>
