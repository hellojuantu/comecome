<script lang="ts">
import type { InjectionKey, PropType, Slots, VNode } from 'vue'
import { Fragment, defineComponent, h, inject, toRaw } from 'vue'

type EditableListRenderer = (props: Record<string, unknown>, slots: Slots) => VNode
export const editableListKey: InjectionKey<EditableListRenderer> = Symbol('editable catalog list')

export default defineComponent({
  inheritAttrs: false,
  props: {
    list: {
      type: Array as PropType<object[]>,
      required: true,
    },
  },
  setup(props, { attrs, slots }) {
    const renderEditableList = inject(editableListKey, null)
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

      return renderEditableList
        ? renderEditableList({ ...attrs, list: props.list, itemKey: getItemKey }, slots)
        : h('div', { class: attrs.class, style: attrs.style }, props.list.map((element, index) =>
          h(Fragment, { key: getItemKey(element) }, renderItem({ element, index }))))
    }
  },
})
</script>
