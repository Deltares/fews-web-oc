import { computed, defineComponent, h, ref } from 'vue'
import { UiListItem } from '../list/index'
import { UiVirtualList, type UiVisibleRows } from '../virtual/index'
import { frame, frameProps, type FrameProps, matrixOf } from '../storyFrame'
import { UiScrollIndex, type UiScrollSection } from './index'

interface Row {
  title: string
  heading?: boolean
}

interface ListHandle {
  scrollToIndex: (index: number, options: { align: 'start' }) => void
  visibleRows?: UiVisibleRows
}

function sectionsOf(rows: Row[], short?: (title: string) => string) {
  return rows.flatMap<UiScrollSection>(({ title, heading }, index) =>
    heading ? { index, label: title, shortLabel: short?.(title) } : [],
  )
}

/** A list with headings and a scroll index of these next to it */
function storyOf(
  label: string,
  rows: Row[],
  sections: UiScrollSection[],
  listHeight = 420,
) {
  return defineComponent({
    props: frameProps,
    setup(props) {
      const list = ref<ListHandle | null>(null)
      const jumps = ref<number[]>([])
      const first = computed(() => list.value?.visibleRows?.first)
      return () =>
        frame(props as FrameProps, () => [
          h(
            'div',
            {
              style: `display: flex; width: 320px; height: ${listHeight}px; border: 1px solid var(--ui-border)`,
            },
            [
              h(
                UiVirtualList<Row>,
                {
                  ref: list as never,
                  items: rows,
                  nav: true,
                  ariaLabel: label,
                  style: 'flex: 1; min-width: 0',
                },
                {
                  default: ({ item }: { item: Row }) =>
                    item.heading
                      ? h('div', { style: 'padding: 6px 10px' }, [
                          h('strong', item.title),
                        ])
                      : h(UiListItem, { title: item.title, onClick: () => {} }),
                },
              ),
              h(UiScrollIndex, {
                sections,
                visible: list.value?.visibleRows,
                onJump: (index: number) => {
                  jumps.value = [...jumps.value, index]
                  list.value?.scrollToIndex(index, { align: 'start' })
                },
              }),
            ],
          ),
          h('output', { 'data-testid': 'first' }, String(first.value)),
          h('output', { 'data-testid': 'jumps' }, jumps.value.join(' ')),
        ])
    },
  })
}

const letterRows = Array.from('ABDEGHKLMNORSTVWZ').flatMap<Row>((letter) => [
  { title: letter, heading: true },
  ...Array.from({ length: 12 }, (_, i) => ({
    title: `${letter}-dorp ${i + 1}`,
  })),
])

/** All letters fit in compact density */
export const Letters = storyOf(
  'Locations',
  letterRows,
  sectionsOf(letterRows),
  520,
)

const day = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'UTC',
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})
const dayRows = Array.from({ length: 60 }, (_, i) =>
  day.format(Date.UTC(2026, 0, 60 - i)),
).flatMap<Row>((title) => [
  { title, heading: true },
  ...Array.from({ length: 3 }, (_, i) => ({ title: `Message ${i + 1}` })),
])

/** More days than fit: some are left out */
export const Days = storyOf(
  'Log',
  dayRows,
  sectionsOf(dayRows, (title) => title.split(' ').slice(1, 3).join(' ')),
  300,
)

/** Light and dark, compact and touch, next to each other */
export const Matrix = matrixOf(Letters, Days)
