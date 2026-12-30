<template>
  <div
    v-if="marks.length > 0"
    ref="root"
    data-name="ui-scroll-marks"
    class="tw:pointer-events-none tw:absolute tw:inset-0 tw:z-20"
  >
    <nav
      :aria-label="ariaLabel ?? t('ui.scrollMarks.label')"
      class="tw:absolute tw:start-0 tw:top-1/2 tw:flex tw:w-6 tw:-translate-y-1/2 tw:flex-col"
      @keydown="onKeydown"
      @wheel="onWheel"
    >
      <button
        type="button"
        tabindex="-1"
        :aria-label="previousLabel"
        :class="[stepClasses, stepState(previous)]"
        @click="previous && jumpTo(previous)"
        @pointerenter="hovered = 'previous'"
        @pointerleave="hovered = null"
      >
        <UiIcon name="mdi-chevron-up" :size="stepIconSize" />
      </button>
      <button
        v-for="(mark, position) in marks"
        :key="mark.id"
        type="button"
        data-mark
        :data-in-view="inView.has(mark.id) ? '' : undefined"
        :aria-label="textOf(mark)"
        :aria-current="mark.id === currentMark?.id ? 'true' : undefined"
        :tabindex="position === tabStop ? 0 : -1"
        :class="[markClasses, !touch && 'tw:pointer-events-auto']"
        @click="onClick(mark, $event)"
        @pointerenter="hovered = position"
        @pointerleave="hovered = null"
        @focus="onFocus(mark, $event)"
        @blur="onBlur"
      >
        <span
          :data-strong="mark.strong ? '' : undefined"
          :class="[
            lineClasses,
            mark.strong && !mark.place ? 'tw:h-1' : 'tw:h-0.5',
            mark.strong ? 'tw:opacity-100' : 'tw:opacity-40',
            mark.ownColor && 'tw:ring-1 tw:ring-(--ui-on-surface)',
            lineWidth(position, mark),
          ]"
          :style="{ backgroundColor: markColor(mark) }"
        />
      </button>
      <button
        type="button"
        tabindex="-1"
        :aria-label="nextLabel"
        :class="[stepClasses, stepState(next)]"
        @click="next && jumpTo(next)"
        @pointerenter="hovered = 'next'"
        @pointerleave="hovered = null"
      >
        <UiIcon name="mdi-chevron-down" :size="stepIconSize" />
      </button>
      <div
        v-if="card"
        data-name="ui-scroll-marks-label"
        aria-hidden="true"
        :class="[
          tooltipClasses,
          'tw:absolute tw:start-full tw:ms-1 tw:w-max tw:-translate-y-1/2',
        ]"
        :style="{ top: `${card.top}px` }"
      >
        <div class="tw:whitespace-nowrap">{{ card.title }}</div>
        <div v-if="card.detail" class="tw:opacity-80">{{ card.detail }}</div>
      </div>
    </nav>
    <div
      v-if="touch && current"
      data-name="ui-scroll-marks-current"
      aria-hidden="true"
      class="tw:absolute tw:inset-x-0 tw:top-2 tw:flex tw:justify-center tw:transition-opacity tw:duration-150 tw:motion-reduce:transition-none"
      :class="scrolling ? 'tw:opacity-100' : 'tw:opacity-0'"
    >
      <span :class="tooltipClasses">{{ current.label }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * Marks in the margin of a long list, one for each of its sections: the days
 * of a log, the letters of a list of names. A section with `place` is instead
 * a mark of a place within one, such as a message to look at: the previous and
 * next buttons and the name on touch skip it.
 *
 * The marks are grouped together, halfway the height of the list, and those of
 * what is in view stand out. A mark grows on hover and keyboard focus, with the
 * two on either side, shows its label, and scrolls to its section when
 * pressed. Above and below the marks are buttons to the previous and next
 * section, which show on hover.
 *
 * On touch the marks only show: there the section at the top of the view is
 * named while the list scrolls.
 *
 * Put it next to the list in a positioned element of the same size, pass it
 * the ref of the UiVirtualList, and give the list a start padding of 24px
 * (`tw:ps-6`) for the marks. The marks are one tab stop; the arrow keys, Home
 * and End move between them.
 */
import {
  computed,
  nextTick,
  onBeforeUnmount,
  ref,
  useTemplateRef,
  watch,
  watchEffect,
} from 'vue'
import { useEventListener, useResizeObserver } from '@vueuse/core'
import { useInputModality } from '@/services/useBreakpoints'
import { focusRingClasses } from '../button/variants'
import { useUiI18n } from '../config'
import UiIcon from '../icon/UiIcon.vue'
import { rovingIndex } from '../list/roving'
import { tooltipClasses } from '../tooltip/classes'
import { highlightRow } from './highlight'
import {
  markAt,
  marksInView,
  pickMarks,
  sectionAfter,
  sectionAt,
  sectionBefore,
  type UiScrollMarksList,
  type UiScrollSection,
} from './marks'

const props = defineProps<{
  /** Sorted by index */
  sections: readonly UiScrollSection[]
  list?: UiScrollMarksList | null
  ariaLabel?: string
  /**
   * The height in px at the top of the scroller that has no rows, such as a
   * header that stays in view. It does not count as room for the marks or
   * as rows in view; put the marks in an element below it @default 0
   */
  inset?: number
}>()

/**
 * Whether there are marks: a list that does not scroll has none. Not set
 * before the list is measured.
 */
const shown = defineModel<boolean>('shown')

const { t } = useUiI18n()

const buttonClasses = [
  'tw:flex tw:w-full tw:shrink-0 tw:cursor-pointer tw:items-center',
  'tw:border-0 tw:bg-transparent tw:p-0 tw:outline-none',
  focusRingClasses(),
]
/** As high as `markHeight` */
const markClasses = [buttonClasses, 'tw:group tw:h-2 tw:ps-1']
/** As high as `stepHeight` */
const stepClasses = [
  buttonClasses,
  'tw:h-6 tw:rounded-(--ui-radius-control) tw:text-(--ui-muted)',
  'tw:opacity-0 tw:hover:opacity-100',
  'tw:transition-opacity tw:duration-120 tw:motion-reduce:transition-none',
]
const lineClasses = [
  'tw:pointer-events-none tw:block tw:shrink-0',
  'tw:group-data-in-view:opacity-100 tw:group-hover:opacity-100 tw:group-focus-visible:opacity-100',
  'tw:transition-[width,opacity] tw:duration-120 tw:motion-reduce:transition-none',
  'ui-scroll-marks__line',
]
/** By the number of marks from the one that is pointed at */
const lineWidths = ['tw:w-5', 'tw:w-3.5', 'tw:w-2.5']
/** A strong mark is never shorter than this */
const strongWidth = 'tw:w-3.5'
/** That of a long mark, also while it is not pointed at */
const longWidth = 'tw:w-5'

const markHeight = 8
const stepHeight = 24
/** The arrow fills the middle half: as wide as a mark, and right above it */
const stepIconSize = 16
/** How long the list counts as scrolling after it last moved, in ms */
const scrollEnd = 1000

const scroller = computed(() => props.list?.scroller)
const scrollerHeight = ref(0)
useResizeObserver(scroller, () => {
  scrollerHeight.value = scroller.value?.clientHeight ?? 0
})
/** The height the rows have */
const height = computed(() =>
  Math.max(scrollerHeight.value - (props.inset ?? 0), 0),
)

/** The mark with focus stays while others change: focus must not be lost */
const focused = ref<string | null>(null)
const marks = computed<UiScrollSection[]>((previous) => {
  // A list that is hidden has no height: its marks stay for when it is shown
  if (props.list && scrollerHeight.value <= 0 && previous) return previous
  // Without anything to scroll there is nowhere to go
  if (!props.list || height.value <= 0 || props.list.size <= height.value)
    return []
  // Neither with one section, but there is with one place
  if (props.sections.length < 2 && !props.sections.some(({ place }) => place))
    return []
  const max = Math.floor((height.value - 2 * stepHeight) / markHeight)
  return pickMarks(props.sections, Math.max(max, 0), focused.value)
})

// The mark with focus can go, such as that of messages that are no longer
// listed: the nearest one gets the focus, else it would drop to the page
watch(marks, async (now, before) => {
  const gone = before.find(({ id }) => id === focused.value)
  if (!gone || now.length === 0 || now.some(({ id }) => id === gone.id)) return
  const distance = ({ index }: UiScrollSection) => Math.abs(index - gone.index)
  const nearest = now.reduce((a, b) => (distance(b) < distance(a) ? b : a))
  await nextTick()
  markButtons()[now.indexOf(nearest)]?.focus()
})

watchEffect(() => {
  // A list that is not measured yet or is hidden has no height: nothing is
  // said, so that a margin for the marks is still there when it is shown
  if (!props.list || scrollerHeight.value <= 0) return
  shown.value = marks.value.length > 0
})

/**
 * A strong mark tells something by itself: it is not dimmed out of view,
 * and its colour is mixed with that of the text, so that it has a contrast
 * of 3:1 with the surface in the light and in the dark theme.
 */
function markColor(mark: UiScrollSection) {
  if (mark.ownColor) return mark.ownColor
  const color = `var(--ui-${mark.color ?? 'muted'})`
  return mark.strong
    ? `color-mix(in srgb, ${color} 75%, var(--ui-contrast))`
    : color
}

function textOf(section: UiScrollSection): string {
  return section.detail ? `${section.label} · ${section.detail}` : section.label
}

const scrollTop = ref(0)
const scrolling = ref(false)
let scrollTimer: ReturnType<typeof setTimeout> | undefined
useEventListener(
  scroller,
  'scroll',
  () => {
    scrollTop.value = scroller.value?.scrollTop ?? 0
    scrolling.value = true
    clearTimeout(scrollTimer)
    scrollTimer = setTimeout(() => (scrolling.value = false), scrollEnd)
  },
  { passive: true },
)
onBeforeUnmount(() => clearTimeout(scrollTimer))

/** The sections, without the places within them */
const starts = computed(() => props.sections.filter(({ place }) => !place))
const current = computed(
  () => props.list && sectionAt(starts.value, props.list, scrollTop.value),
)
const currentMark = computed(
  () => props.list && markAt(marks.value, props.list, scrollTop.value),
)
const inView = computed(() =>
  props.list
    ? marksInView(marks.value, props.list, scrollTop.value, height.value)
    : new Set<string>(),
)
const previous = computed(
  () => props.list && sectionBefore(starts.value, props.list, scrollTop.value),
)
const next = computed(() => {
  // At the end the list can't scroll further
  if (!props.list || scrollTop.value + height.value >= props.list.size - 1)
    return undefined
  return sectionAfter(starts.value, props.list, scrollTop.value)
})

const previousLabel = computed(() =>
  t('ui.scrollMarks.previous', { label: previous.value?.label ?? '' }),
)
const nextLabel = computed(() =>
  t('ui.scrollMarks.next', { label: next.value?.label ?? '' }),
)

function stepState(target: UiScrollSection | null | undefined) {
  if (!target) return 'tw:invisible'
  return !touch.value && 'tw:pointer-events-auto'
}

const root = useTemplateRef('root')
const container = computed(() => root.value?.parentElement)

// Follows the pointer in use, for devices that have both
const { coarsePointer } = useInputModality()
const usedTouch = ref<boolean>()
const touch = computed(() => usedTouch.value ?? coarsePointer.value)
useEventListener(
  container,
  ['pointerdown', 'pointermove'],
  (event: PointerEvent) => {
    usedTouch.value = event.pointerType === 'touch'
  },
  { passive: true },
)

/** The position of a mark, or one of the buttons around them */
const hovered = ref<number | 'previous' | 'next' | null>(null)
const focusVisible = ref(false)
const pointedAt = computed(() => {
  if (hovered.value !== null) return hovered.value
  if (!focusVisible.value) return null
  return marks.value.findIndex((mark) => mark.id === focused.value)
})

function lineWidth(
  position: number,
  { strong, long }: UiScrollSection,
): string {
  if (strong && long) return longWidth
  const rest = strong ? strongWidth : 'tw:w-2'
  if (typeof pointedAt.value !== 'number' || pointedAt.value < 0) return rest
  const distance = Math.abs(position - pointedAt.value)
  // The mark that is pointed at is the longest, also next to a strong one
  if (strong && distance > 0) return strongWidth
  return lineWidths[distance] ?? rest
}

const card = computed(() => {
  const marksHeight = marks.value.length * markHeight
  if (pointedAt.value === 'previous') {
    return (
      previous.value && {
        title: previousLabel.value,
        detail: previous.value.detail,
        top: stepHeight / 2,
      }
    )
  }
  if (pointedAt.value === 'next') {
    return (
      next.value && {
        title: nextLabel.value,
        detail: next.value.detail,
        top: stepHeight * 1.5 + marksHeight,
      }
    )
  }
  const mark = marks.value[pointedAt.value ?? -1]
  return (
    mark && {
      title: mark.label,
      detail: mark.detail,
      top: stepHeight + ((pointedAt.value ?? 0) + 0.5) * markHeight,
    }
  )
})

const lastFocused = ref<string | null>(null)
const tabStop = computed(() => {
  const positionOf = (id?: string | null) =>
    marks.value.findIndex((mark) => mark.id === id)
  const last = positionOf(lastFocused.value)
  return last >= 0 ? last : Math.max(0, positionOf(currentMark.value?.id))
})

function onFocus(mark: UiScrollSection, event: FocusEvent) {
  lastFocused.value = mark.id
  focused.value = mark.id
  focusVisible.value = (event.target as HTMLElement).matches(':focus-visible')
}

function onBlur() {
  focused.value = null
  focusVisible.value = false
}

let stopHighlight: (() => void) | undefined
onBeforeUnmount(() => stopHighlight?.())

function jumpTo(section: UiScrollSection) {
  props.list?.scrollToIndex(section.index, { align: 'start' })
  stopHighlight?.()
  if (scroller.value) {
    stopHighlight = highlightRow(scroller.value, section.index)
  }
}

function onClick(mark: UiScrollSection, event: MouseEvent) {
  // The first touch on a device that also has a mouse; a key has no detail
  if (touch.value && event.detail > 0) return
  jumpTo(mark)
}

function onKeydown(event: KeyboardEvent) {
  if (event.altKey || event.ctrlKey || event.metaKey) return
  const position = rovingIndex(tabStop.value, marks.value.length, event.key)
  if (position === null) return
  event.preventDefault()
  markButtons()[position]?.focus()
}

function markButtons(): HTMLElement[] {
  return [...(root.value?.querySelectorAll<HTMLElement>('[data-mark]') ?? [])]
}

// The marks lie over the scroller, not in it. A list around it, such as the log
// display around the messages of a run, only scrolls once this one is at its
// end. A wheel may count in lines or pages instead of pixels.
function onWheel(event: WheelEvent) {
  const element = scroller.value
  // With Ctrl, or a pinch, the wheel zooms the page
  if (!element || event.ctrlKey) return
  const room =
    event.deltaY < 0
      ? element.scrollTop
      : element.scrollHeight - element.clientHeight - element.scrollTop
  if (event.deltaY === 0 || room < 1) return
  event.preventDefault()
  let unit = 1
  if (event.deltaMode === WheelEvent.DOM_DELTA_LINE) unit = 16
  if (event.deltaMode === WheelEvent.DOM_DELTA_PAGE) unit = height.value
  props.list?.scrollBy(event.deltaY * unit)
}
</script>

<style scoped>
/* Forced colours paint a background like the surface: the line would be gone */
@media (forced-colors: active) {
  .ui-scroll-marks__line {
    forced-color-adjust: none;
    /* Over the colour of the mark, which is set on the element */
    background: CanvasText !important;
  }
}
</style>
