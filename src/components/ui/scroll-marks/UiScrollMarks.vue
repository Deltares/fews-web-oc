<template>
  <nav
    v-if="marks.length > 0"
    ref="root"
    data-name="ui-scroll-marks"
    :aria-label="ariaLabel ?? t('ui.scrollMarks.label')"
    class="tw:pointer-events-none tw:absolute tw:inset-y-0 tw:end-0 tw:z-20"
    :style="{ width: `${barWidth}px` }"
    @keydown="onKeydown"
    @wheel="onWheel"
  >
    <button
      v-for="(mark, position) in marks"
      :key="mark.label"
      type="button"
      :aria-label="mark.label"
      :tabindex="position === tabStop ? 0 : -1"
      :class="markClasses"
      :style="{ top: `${buttonTop(mark)}px`, height: `${markHeight}px` }"
      @click="list?.scrollToIndex(mark.index, { align: 'start' })"
      @pointerenter="hovered = mark.label"
      @pointerleave="hovered = null"
      @focus="onFocus(mark, $event)"
      @blur="onBlur"
    >
      <span
        class="tw:block tw:h-0.5 tw:w-full tw:group-hover:h-1"
        :style="{ background: `var(--ui-${mark.color ?? 'muted'})` }"
      />
    </button>
    <div
      v-if="labelled"
      data-name="ui-scroll-marks-label"
      aria-hidden="true"
      :class="[
        tooltipClasses,
        'tw:absolute tw:end-full tw:me-1 tw:-translate-y-1/2 tw:whitespace-nowrap',
      ]"
      :style="{ top: `clamp(1rem, ${labelled.top}px, calc(100% - 1rem))` }"
    >
      {{ labelled.label }}
    </div>
  </nav>
</template>

<script setup lang="ts">
/**
 * Marks on the scrollbar of a long list where its sections start: the days of
 * a log, the letters of a list of names. A mark shows its label on hover and
 * keyboard focus, and scrolls to its section when pressed.
 *
 * Put it next to the list in a positioned element of the same size, and pass
 * it the ref of the UiVirtualList. The marks are one tab stop; the arrow keys,
 * Home and End move between them.
 */
import { computed, ref, useTemplateRef } from 'vue'
import { useResizeObserver } from '@vueuse/core'
import { focusRingClasses } from '../button/variants'
import { useUiI18n } from '../config'
import { rovingIndex } from '../list/roving'
import { tooltipClasses } from '../tooltip/classes'
import {
  placeMarks,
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
  'tw:group tw:pointer-events-auto tw:absolute tw:flex tw:w-full tw:cursor-pointer tw:items-center',
  'tw:border-0 tw:bg-transparent tw:p-0 tw:outline-none',
  focusRingClasses(),
]

/** The height to press, around the thin line that shows */
const markHeight = 8
/** Leaves room between the marks to press and drag the scrollbar */
const markGap = 24
/** For scrollbars that lie over the content and take no width */
const overlayBarWidth = 12

const height = ref(0)
const barWidth = ref(overlayBarWidth)
useResizeObserver(
  () => props.list?.scroller,
  () => {
    const el = props.list?.scroller
    if (!el) return
    height.value = el.clientHeight
    const { borderLeftWidth, borderRightWidth } = getComputedStyle(el)
    const borders =
      Number.parseFloat(borderLeftWidth) + Number.parseFloat(borderRightWidth)
    const width = el.offsetWidth - el.clientWidth - borders
    barWidth.value = width > 0 ? width : overlayBarWidth
  },
)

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

const root = useTemplateRef('root')
const hovered = ref<string | null>(null)
const focusVisible = ref(false)
const labelled = computed(() => {
  const label = hovered.value ?? (focusVisible.value ? focused.value : null)
  return marks.value.find((mark) => mark.label === label)
})

const lastFocused = ref<string | null>(null)
const tabStop = computed(() =>
  Math.max(
    0,
    marks.value.findIndex((mark) => mark.label === lastFocused.value),
  ),
)

function onFocus(mark: UiScrollMark, event: FocusEvent) {
  lastFocused.value = mark.label
  focused.value = mark.label
  focusVisible.value = (event.target as HTMLElement).matches(':focus-visible')
}

function onBlur() {
  focused.value = null
  focusVisible.value = false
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
