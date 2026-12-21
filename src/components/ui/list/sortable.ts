import {
  createChange,
  createReorder,
  definePrimitive,
  type ReorderDraft,
} from '@ui-sdk/core'
import { createParts } from '@ui-sdk/vue/primitive'

type Options = { value: string[]; onValueChange?: (value: string[]) => void }
const sortable = definePrimitive({
  name: 'sortable',
  options: { value: 'list', onValueChange: 'callback' },
  controlled: ['value'],
  state: (options: Options) => ({
    value: options.value,
    moving: null as ReorderDraft | null,
  }),
  sync: (options) => ({ value: options.value }),
  api: (context) => {
    const change = createChange(context)
    return {
      reorder: createReorder(context, {
        slot: 'item',
        key: 'value',
        draft: 'moving',
        set: (value, details) => change('value', value, details),
        preview: true,
        createAutoScroll: { edge: 40, speed: 12 },
      }),
    }
  },
  slots: (slot) => ({
    root: slot<{}, { order: string[] }>({
      state: (state, { api }) => ({ order: api.reorder.order(state) }),
    }),
    item: slot<{ value: string }>({
      props: { value: 'string' },
      attrs: (state, { api, key }) => ({
        'data-dragging': api.reorder.dragging(state, key) ? '' : undefined,
      }),
      bind: (el, part) => part.api.reorder.bind(el, part),
    }),
    handle: slot<{ value: string }>({
      props: { value: 'string' },
      attrs: () => ({ type: 'button', style: 'touch-action:none' }),
      on: {
        keydown: (event, { api, key }) => api.reorder.keydown(event, key),
        pointerdown: (event, { api, key }) =>
          api.reorder.pointerdown(event, key),
      },
    }),
  }),
})
export const {
  Root: SortableRoot,
  Item: SortableItem,
  Handle: SortableHandle,
} = createParts(sortable, { root: 'ul', item: 'li', handle: 'button' })
