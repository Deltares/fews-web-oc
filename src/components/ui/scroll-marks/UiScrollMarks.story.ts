import { defineComponent, h, ref } from 'vue'
import type { UiIconColor } from '../icon/icon'
import { UiListItem } from '../list/index'
import { UiVirtualList } from '../virtual/index'
import { frame, frameProps, type FrameProps, matrixOf } from '../storyFrame'
import { UiScrollMarks, type UiScrollMarksList } from './index'

interface Row {
  title: string
  heading?: boolean
  color?: UiIconColor
}

function renderRow({ item }: { item: Row }) {
  return item.heading
    ? h('div', { style: 'height: 48px' }, [h('strong', item.title)])
    : h(UiListItem, { title: item.title, onClick: () => {} })
}

interface Group {
  title: string
  count: number
  color?: UiIconColor
  priority?: number
}

/** A list with headings, and marks where these are */
function storyOf(label: string, groups: Group[]) {
  const rows = groups.flatMap<Row>(({ title, count, color }) => [
    { title, heading: true, color },
    ...Array.from({ length: count }, (_, i) => ({ title: `Item ${i + 1}` })),
  ])
  const counts = Object.fromEntries(groups.map((g) => [g.title, g.count]))
  const priorities = Object.fromEntries(
    groups.map((g) => [g.title, g.priority]),
  )
  const sections = rows.flatMap(({ title, heading, color }, index) =>
    heading
      ? {
          id: title,
          index,
          label: title,
          detail: `${counts[title]} items`,
          color,
          priority: priorities[title],
        }
      : [],
  )
  return defineComponent({
    props: frameProps,
    setup(props) {
      const list = ref<UiScrollMarksList | null>(null)
      return () =>
        frame(props as FrameProps, () =>
          h(
            'div',
            {
              style:
                'position: relative; width: 320px; height: 400px; border: 1px solid var(--ui-border)',
            },
            [
              h(
                UiVirtualList<Row>,
                {
                  ref: list as never,
                  items: rows,
                  // Not the real height of any row: the marks move to their
                  // place as rows are measured
                  itemHeight: 30,
                  height: '100%',
                  nav: true,
                  ariaLabel: label,
                },
                { default: renderRow },
              ),
              h(UiScrollMarks, { sections, list: list.value }),
            ],
          ),
        )
    },
  })
}

/** Sections of different lengths */
export const Letters = storyOf('Locations', [
  { title: 'A', count: 40 },
  { title: 'B', count: 10 },
  { title: 'D', count: 60 },
  { title: 'K', count: 20, color: 'error' },
  { title: 'Z', count: 2 },
])

/** More sections than there is room for; every 50th goes first */
export const Many = storyOf(
  'Log',
  Array.from({ length: 200 }, (_, i) => ({
    title: `Day ${i + 1}`,
    count: 3,
    priority: i % 50 === 0 ? 1 : 0,
  })),
)

/** Everything fits: no scrollbar, so no marks */
export const Short = storyOf('Short', [
  { title: 'A', count: 2 },
  { title: 'B', count: 2 },
])

/** Light and dark, compact and touch, next to each other */
export const Matrix = matrixOf(Letters, Many)
