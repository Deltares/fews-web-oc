import { defineComponent, h, ref } from 'vue'
import { UiVirtualList } from './index'
import { UiListItem } from '../list/index'
import { frame, frameProps, type FrameProps, matrixOf } from '../storyFrame'

interface Location {
  id: string
  name: string
  river: string
}

const locations: Location[] = Array.from({ length: 10_000 }, (_, i) => ({
  id: `loc${i}`,
  name: `Location ${i}`,
  river: ['Rhine', 'Meuse', 'IJssel'][i % 3],
}))

export const Nav = defineComponent({
  props: frameProps,
  setup(props) {
    const clicked = ref('')
    return () =>
      frame(props as FrameProps, () => [
        h(
          UiVirtualList<Location>,
          {
            items: locations,
            itemKey: 'id',
            itemHeight: 48,
            height: 280,
            nav: true,
            ariaLabel: 'Locations',
            style: 'width: 320px; border: 1px solid var(--ui-border)',
          },
          {
            default: ({ item }: { item: Location }) =>
              h(UiListItem, {
                title: item.name,
                subtitle: item.river,
                prependIcon: 'mdi-map-marker',
                disabled: item.id === 'loc2',
                onClick: () => (clicked.value = item.id),
              }),
          },
        ),
        h('output', { 'data-testid': 'clicked' }, clicked.value),
      ])
  },
})

export const LoadMore = defineComponent({
  props: frameProps,
  setup(props) {
    const items = ref(locations.slice(0, 50))
    return () =>
      frame(props as FrameProps, () => [
        h(
          UiVirtualList<Location>,
          {
            items: items.value,
            itemKey: 'id',
            height: 280,
            ariaLabel: 'Locations',
            style: 'width: 320px; border: 1px solid var(--ui-border)',
            onEnd: () => {
              const n = items.value.length
              if (n < locations.length) {
                items.value = locations.slice(0, n + 50)
              }
            },
          },
          {
            default: ({ item }: { item: Location }) =>
              h(UiListItem, { title: item.name }),
          },
        ),
        h('output', { 'data-testid': 'count' }, String(items.value.length)),
      ])
  },
})

/** Light and dark, compact and touch, next to each other */
export const Matrix = matrixOf(Nav)
