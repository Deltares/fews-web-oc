<template>
  <div
    :ref="bindScroller"
    data-name="ui-virtual-list"
    class="tw:relative tw:overflow-auto tw:overscroll-contain"
    :style="scrollerStyle"
    @keydown="onKeydown"
    @focusin="onFocusin"
  >
    <component
      :is="list ? 'ul' : 'div'"
      :aria-label="ariaLabel"
      class="tw:relative tw:m-0 tw:w-full tw:list-none tw:p-0"
      :style="{ height: `${size}px` }"
    >
      <component
        :is="list ? 'li' : 'div'"
        v-for="row in rows"
        :key="row.key"
        :ref="measure(row.index)"
        :aria-setsize="list ? items.length : undefined"
        :aria-posinset="list ? row.index + 1 : undefined"
        :data-index="row.index"
        class="tw:absolute tw:inset-x-0 tw:top-0 tw:flex tw:flex-col"
        :style="{ transform: `translateY(${row.start}px)` }"
      >
        <slot
          :item="items[row.index]"
          :index="row.index"
          :tab-stop="nav && row.index === tabStop"
        />
      </component>
    </component>
  </div>
</template>

<script setup lang="ts" generic="T">
/**
 * A long list that renders only the rows in view, in place of
 * v-virtual-scroll. Rows may differ in height: each is measured, `itemHeight`
 * is the guess before that. The row with focus stays rendered.
 *
 * With `nav`, the links and buttons in the rows are one tab stop and the arrow
 * keys, Home and End move between them, scrolling rows into view, like UiList
 * `nav`. UiListItems in the rows render without their `<li>`: the row is the
 * list item.
 */
import {
  computed,
  nextTick,
  onMounted,
  onUpdated,
  ref,
  type StyleValue,
} from 'vue'
import { listActionSelector, rovingIndex } from '../list/roving'
import { provideListItemTag } from '../list/list'
import { cssLength, useVirtualizer } from './useVirtualizer'

const props = withDefaults(
  defineProps<{
    items: readonly T[]
    /** A property of the items, or a function, that keys each row */
    itemKey?: keyof T | ((item: T, index: number) => string | number)
    /** The height of a row before it is measured, in px */
    itemHeight?: number
    /** Height of the scroller: a number is px. Without it, it takes the height of its container */
    height?: number | string
    maxHeight?: number | string
    /** Rows rendered past each edge */
    overscan?: number
    /** Rows are list items: role list, with their position in the full list */
    list?: boolean
    /** One tab stop, arrow keys between the rows */
    nav?: boolean
    ariaLabel?: string
    /**
     * When the items change, the row in view with the highest rank stays at its
     * place, the first one of those with the same rank. With 0 for all, or
     * without this, the list stays where it was scrolled to. Needs `itemKey`.
     */
    placeRank?: (item: T, isAtTop: boolean) => number
  }>(),
  {
    itemKey: undefined,
    itemHeight: 36,
    height: undefined,
    maxHeight: undefined,
    overscan: 4,
    list: true,
    nav: false,
    ariaLabel: undefined,
    placeRank: undefined,
  },
)

const emit = defineEmits<{
  /** The end of the list came near: load more */
  end: []
}>()

defineSlots<{
  /** `tabStop` is the row with the tab stop, for its other controls */
  default(props: { item: T; index: number; tabStop: boolean }): unknown
}>()

provideListItemTag('div')

function keyOf(index: number): string {
  const item = props.items[index]
  const key = props.itemKey
  if (typeof key === 'function') return String(key(item, index))
  if (key !== undefined && item != null) {
    return String((item as Record<PropertyKey, unknown>)[key as PropertyKey])
  }
  return String(index)
}

// Roving focus over rows, not just the rendered ones: the tab stop's row
// stays rendered
const tabStop = ref(0)

const {
  scroller,
  bindScroller,
  rows,
  size,
  offsetOf,
  scrollBy,
  measure,
  scrollToIndex,
} = useVirtualizer({
  count: () => props.items.length,
  estimate: () => props.itemHeight,
  key: keyOf,
  overscan: props.overscan,
  keep: () => (props.nav ? [tabStop.value] : []),
  onEnd: () => emit('end'),
  deps: () => props.items,
  placeRank: (index, isAtTop) =>
    props.placeRank?.(props.items[index], isAtTop) ?? 0,
})

const scrollerStyle = computed<StyleValue>(() => ({
  height: cssLength(props.height),
  maxHeight: cssLength(props.maxHeight),
}))

function rowElement(index: number): HTMLElement | null {
  return (
    scroller.value?.querySelector<HTMLElement>(`[data-index="${index}"]`) ??
    null
  )
}

function actionIn(row: HTMLElement | null): HTMLElement | null {
  return row?.querySelector<HTMLElement>(listActionSelector) ?? null
}

function syncTabStop() {
  const el = scroller.value
  if (!props.nav || !el) return
  if (tabStop.value >= props.items.length) {
    tabStop.value = Math.max(0, props.items.length - 1)
  }
  const rendered = [...el.querySelectorAll<HTMLElement>('[data-index]')]
  // A row without a link or button, such as a heading, can't have the tab stop
  const stop = rowElement(tabStop.value)
  if (stop && !actionIn(stop)) {
    const next = rendered.find((row) => actionIn(row))
    if (next) tabStop.value = Number(next.dataset.index)
  }
  for (const row of rendered) {
    const action = actionIn(row)
    if (!action) continue
    const tabIndex = Number(row.dataset.index) === tabStop.value ? '0' : '-1'
    if (action.getAttribute('tabindex') !== tabIndex) {
      action.setAttribute('tabindex', tabIndex)
    }
  }
}
onMounted(syncTabStop)
onUpdated(syncTabStop)

function canFocus(action: HTMLElement): boolean {
  return (
    action.getAttribute('aria-disabled') !== 'true' &&
    !action.matches(':disabled')
  )
}

/** The element of a row once it renders, waiting up to `frames` frames */
function renderedRow(
  index: number,
  frames: number,
): Promise<HTMLElement | null> {
  const row = rowElement(index)
  if (row || frames === 0) return Promise.resolve(row)
  return new Promise(requestAnimationFrame).then(() =>
    renderedRow(index, frames - 1),
  )
}

/** The action of a row, rendering the row first if it is scrolled away */
async function renderedAction(index: number): Promise<HTMLElement | null> {
  const now = rowElement(index)
  if (now) return actionIn(now)
  scrollToIndex(index)
  await nextTick()
  // The virtualizer renders the row on the next frame after it scrolls
  return actionIn(await renderedRow(index, 5))
}

/**
 * Focuses the first row from `index` on, going `step`, whose action can take
 * focus: rows that are disabled or have no link or button are skipped. The
 * tab stop moves only once the focus does.
 */
async function focusRow(index: number, step: 1 | -1, options?: FocusOptions) {
  for (let i = index; i >= 0 && i < props.items.length; i += step) {
    const action = await renderedAction(i)
    if (!action || !canFocus(action)) continue
    scrollToIndex(i)
    action.focus(options)
    if (document.activeElement === action) {
      tabStop.value = i
      syncTabStop()
      return
    }
  }
}

function onKeydown(event: KeyboardEvent) {
  if (!props.nav || event.altKey || event.ctrlKey || event.metaKey) return
  const target = event.target as HTMLElement
  const row = target.closest<HTMLElement>('[data-index]')
  if (!row || !target.closest(listActionSelector)) return
  const current = Number(row.dataset.index)
  const index = rovingIndex(current, props.items.length, event.key)
  if (index === null) return
  event.preventDefault()
  if (index === current) return
  void focusRow(index, moveStep(event.key, index, current))
}

/** The direction to look for a row that takes focus */
function moveStep(key: string, index: number, current: number): 1 | -1 {
  if (key === 'Home') return 1
  if (key === 'End') return -1
  return index > current ? 1 : -1
}

function onFocusin(event: FocusEvent) {
  const row = (event.target as HTMLElement).closest<HTMLElement>('[data-index]')
  if (props.nav && row) {
    tabStop.value = Number(row.dataset.index)
    syncTabStop()
  }
}

defineExpose({
  /** Scrolls a row into view */
  scrollToIndex,
  /** Focuses the link or button of a row, or of the first one after it */
  focusRow: (index: number, options?: FocusOptions) =>
    focusRow(index, 1, options),
  // For UiScrollMarks
  scroller,
  size,
  offsetOf,
  scrollBy,
})
</script>
