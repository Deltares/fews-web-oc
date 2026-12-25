<template>
  <div
    v-if="marks.length > 0"
    ref="root"
    data-name="ui-scroll-marks"
    :data-active="active ? '' : undefined"
    class="tw:group/marks tw:pointer-events-none tw:absolute tw:inset-0 tw:z-20"
  >
    <nav
      :aria-label="ariaLabel ?? t('ui.scrollMarks.label')"
      class="tw:absolute tw:inset-y-0 tw:end-0"
      :style="{ width: `${barWidth / 2}px` }"
      @keydown="onKeydown"
      @wheel="onWheel"
    >
      <button
        v-for="(mark, position) in marks"
        :key="mark.id"
        type="button"
        :aria-label="textOf(mark)"
        :aria-current="mark.id === current?.id ? 'true' : undefined"
        :tabindex="position === tabStop ? 0 : -1"
        :class="[markClasses, !touch && 'tw:pointer-events-auto']"
        :style="{ top: `${buttonTop(mark)}px`, height: `${markHeight}px` }"
        @click="onClick(mark, $event)"
        @pointerenter="hovered = mark.id"
        @pointerleave="hovered = null"
        @focus="onFocus(mark, $event)"
        @blur="onBlur"
      >
        <span
          :class="lineClasses"
          :style="{ background: `var(--ui-${mark.color ?? 'muted'})` }"
        />
      </button>
      <div
        v-if="labelled"
        data-name="ui-scroll-marks-label"
        aria-hidden="true"
        :class="[
          tooltipClasses,
          'tw:absolute tw:end-full tw:-translate-y-1/2 tw:whitespace-nowrap',
        ]"
        :style="{
          top: `clamp(1rem, ${labelled.top}px, calc(100% - 1rem))`,
          marginInlineEnd: `calc(${barWidth / 2}px + 0.25rem)`,
        }"
      >
        {{ textOf(labelled) }}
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
 * Marks on the scrollbar of a long list where its sections start: the days of
 * a log, the letters of a list of names. They lie on the outer half of the
 * scrollbar, and are faint until the list is used. A mark shows its label on
 * hover and keyboard focus, and scrolls to its section when pressed. The mark
 * of the section at the top of the view is longer.
 *
 * On touch the marks only show: there the section at the top of the view is
 * named while the list scrolls.
 *
 * Put it next to the list in a positioned element of the same size, and pass
 * it the ref of the UiVirtualList. The marks are one tab stop; the arrow keys,
 * Home and End move between them.
 */
import { computed, onBeforeUnmount, ref, useTemplateRef } from 'vue'
import { useEventListener, useResizeObserver } from '@vueuse/core'
import { useInputModality } from '@/services/useBreakpoints'
import { focusRingClasses } from '../button/variants'
import { useUiI18n } from '../config'
import { rovingIndex } from '../list/roving'
import { tooltipClasses } from '../tooltip/classes'
import { highlightRow } from './highlight'
import {
  placeMarks,
  sectionAt,
  type UiScrollMark,
  type UiScrollMarksList,
  type UiScrollSection,
} from './marks'

const props = defineProps<{
  /** Sorted by index */
  sections: readonly UiScrollSection[]
  list?: UiScrollMarksList | null
  ariaLabel?: string
}>()

const { t } = useUiI18n()

const markClasses = [
  'tw:group tw:absolute tw:flex tw:w-full tw:cursor-pointer tw:items-center tw:justify-end',
  'tw:border-0 tw:bg-transparent tw:p-0 tw:outline-none',
  focusRingClasses(),
]
// Grows towards the list, over the inner half of the scrollbar
const lineClasses = [
  'tw:pointer-events-none tw:block tw:h-px tw:w-full tw:shrink-0 tw:opacity-50',
  'tw:group-data-active/marks:h-0.5 tw:group-data-active/marks:opacity-100',
  'tw:group-aria-[current]:w-3/2 tw:group-hover:w-2/1 tw:group-focus-visible:w-2/1',
  'tw:transition-[width,opacity] tw:duration-120 tw:motion-reduce:transition-none',
]

/** The height to press, around the thin line that shows */
const markHeight = 8
/** Leaves room between the marks to press and drag the scrollbar */
const markGap = 24
/** For scrollbars that lie over the content and take no width */
const overlayBarWidth = 12
/** How long the list counts as scrolling after it last moved, in ms */
const scrollEnd = 1000

const scroller = computed(() => props.list?.scroller)
const height = ref(0)
const barWidth = ref(overlayBarWidth)
useResizeObserver(scroller, () => {
  const el = scroller.value
  if (!el) return
  height.value = el.clientHeight
  const { borderLeftWidth, borderRightWidth } = getComputedStyle(el)
  const borders =
    Number.parseFloat(borderLeftWidth) + Number.parseFloat(borderRightWidth)
  const width = el.offsetWidth - el.clientWidth - borders
  barWidth.value = width > 0 ? width : overlayBarWidth
})

/** The mark with focus stays while others move: focus must not be lost */
const focused = ref<string | null>(null)
const marks = computed(() =>
  props.list
    ? placeMarks(
        props.sections,
        props.list,
        height.value,
        markGap,
        focused.value,
      )
    : [],
)

function buttonTop(mark: UiScrollMark): number {
  const top = mark.top - markHeight / 2
  return Math.min(Math.max(top, 0), height.value - markHeight)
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

const current = computed(() =>
  props.list
    ? sectionAt(props.sections, props.list, scrollTop.value)
    : undefined,
)

const root = useTemplateRef('root')
const container = computed(() => root.value?.parentElement)

// Follows the pointer in use, for devices that have both
const { coarsePointer } = useInputModality()
const usedTouch = ref<boolean>()
const touch = computed(() => usedTouch.value ?? coarsePointer.value)
const pointerInside = ref(false)
useEventListener(
  container,
  ['pointerdown', 'pointermove'],
  (event: PointerEvent) => {
    usedTouch.value = event.pointerType === 'touch'
    pointerInside.value = !usedTouch.value
  },
  { passive: true },
)
useEventListener(container, 'pointerleave', () => {
  pointerInside.value = false
})

const hovered = ref<string | null>(null)
const focusVisible = ref(false)
const labelled = computed(() => {
  const id = hovered.value ?? (focusVisible.value ? focused.value : null)
  return marks.value.find((mark) => mark.id === id)
})
const active = computed(
  () => pointerInside.value || scrolling.value || focusVisible.value,
)

const lastFocused = ref<string | null>(null)
const tabStop = computed(() =>
  Math.max(
    0,
    marks.value.findIndex((mark) => mark.id === lastFocused.value),
  ),
)

function onFocus(mark: UiScrollMark, event: FocusEvent) {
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

function onClick(mark: UiScrollMark, event: MouseEvent) {
  // The first touch on a device that also has a mouse; a key has no detail
  if (touch.value && event.detail > 0) return
  props.list?.scrollToIndex(mark.index, { align: 'start' })
  stopHighlight?.()
  if (scroller.value) stopHighlight = highlightRow(scroller.value, mark.index)
}

function onKeydown(event: KeyboardEvent) {
  if (event.altKey || event.ctrlKey || event.metaKey) return
  const next = rovingIndex(tabStop.value, marks.value.length, event.key)
  if (next === null) return
  event.preventDefault()
  root.value?.querySelectorAll('button')[next]?.focus()
}

// The marks lie over the scroller, not in it. A wheel may count in lines or
// pages instead of pixels.
function onWheel(event: WheelEvent) {
  let unit = 1
  if (event.deltaMode === WheelEvent.DOM_DELTA_LINE) unit = 16
  if (event.deltaMode === WheelEvent.DOM_DELTA_PAGE) unit = height.value
  props.list?.scrollBy(event.deltaY * unit)
}
</script>
