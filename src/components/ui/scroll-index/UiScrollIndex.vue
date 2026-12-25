<template>
  <nav
    v-if="sections.length > 1"
    ref="root"
    data-name="ui-scroll-index"
    :aria-label="ariaLabel ?? t('ui.scrollIndex.label')"
    :data-revealed="floating && revealed ? '' : undefined"
    class="tw:flex tw:flex-col tw:justify-center"
    :class="
      floating
        ? 'tw:pointer-events-none tw:absolute tw:inset-y-0 tw:end-4 tw:z-20 tw:opacity-0 tw:transition-opacity tw:data-revealed:opacity-100 tw:motion-reduce:transition-none'
        : 'tw:relative tw:min-h-0 tw:shrink-0 tw:self-stretch'
    "
  >
    <ul
      ref="strip"
      class="tw:m-0 tw:flex tw:max-h-full tw:touch-none tw:list-none tw:flex-col tw:overflow-hidden tw:p-0 tw:select-none"
      :class="
        floating && [
          'tw:rounded-(--ui-radius-control) tw:bg-(--ui-surface) tw:shadow-(--ui-shadow)',
          revealed && 'tw:pointer-events-auto',
        ]
      "
      @pointerdown="onPointerdown"
      @keydown="onKeydown"
      @focusout="onFocusout"
    >
      <li
        v-for="(position, slot) in shown"
        :key="slot"
        :ref="slot === 0 ? 'firstSlot' : undefined"
        class="tw:flex tw:h-(--ui-item-height) tw:shrink-0"
      >
        <button
          type="button"
          :aria-label="sections[position].label"
          :aria-current="position === current ? 'true' : undefined"
          :tabindex="slot === tabStop ? 0 : -1"
          :class="buttonClasses"
          @click="jumpTo(position)"
          @focus="onFocus(slot, $event)"
        >
          {{ labelOf(sections[position]) }}
        </button>
      </li>
    </ul>
    <!-- Keeps the strip as wide as its widest label, whichever are shown -->
    <div aria-hidden="true" class="tw:invisible tw:h-0 tw:overflow-hidden">
      <div v-for="text in widthTexts" :key="text" :class="labelClasses">
        {{ text }}
      </div>
    </div>
    <div
      v-if="dragged && sections[dragged.position]"
      data-name="ui-scroll-index-bubble"
      aria-hidden="true"
      :class="[
        tooltipClasses,
        'tw:pointer-events-none tw:absolute tw:end-full tw:z-20 tw:me-2 tw:-translate-y-1/2 tw:font-medium tw:whitespace-nowrap',
      ]"
      :style="{ top: `${dragged.top}px` }"
    >
      {{ sections[dragged.position].label }}
    </div>
  </nav>
</template>

<script setup lang="ts">
/**
 * The sections of a long sorted list in a strip next to it: the letters of a
 * list of names, the days of a log. Press one to jump to it, or drag along the
 * strip to go through all of them. When not all fit, some are left out; the
 * drag still reaches those.
 *
 * Put it next to the list in a flex row that has a height, give it the rows in
 * view (`visibleRows` of UiVirtualList) and scroll the list on `jump`. The
 * strip is one tab stop; the arrow keys, Home and End move in it.
 *
 * With `floating` it lies over the list, next to the scrollbar, and takes no
 * room: for narrow panels. Its parent, which must be positioned, holds the
 * list. It shows when the pointer is at the scrollbar, on keyboard focus, and
 * without a pointer that hovers while the list scrolls.
 */
import {
  computed,
  nextTick,
  onBeforeUnmount,
  ref,
  shallowRef,
  useTemplateRef,
  watch,
} from 'vue'
import {
  useEventListener,
  useMediaQuery,
  useResizeObserver,
} from '@vueuse/core'
import { bindDrag, dragThreshold, isRTL } from '@ui-sdk/core'
import { useUiI18n } from '../config'
import { listFocusRingClasses, listRowRadius } from '../list/classes'
import { rovingIndex } from '../list/roving'
import { tooltipClasses } from '../tooltip/classes'
import type { UiVisibleRows } from '../virtual/useVirtualizer'
import {
  currentSection,
  sampleSections,
  type UiScrollSection,
} from './sections'

const props = defineProps<{
  /** Sorted by index. With fewer than two there is nothing to show */
  sections: readonly UiScrollSection[]
  /** The rows of the list in view, to mark the current section */
  visible?: UiVisibleRows
  ariaLabel?: string
  floating?: boolean
}>()

const emit = defineEmits<{
  /** Scroll the first row of the section to the top of the list */
  jump: [index: number, section: UiScrollSection]
}>()

const { t } = useUiI18n()

const labelClasses =
  'tw:px-1 tw:text-[0.875em] tw:font-bold tw:whitespace-nowrap tw:tabular-nums'
const buttonClasses = [
  'tw:flex tw:min-w-(--ui-item-height) tw:flex-1 tw:cursor-pointer tw:items-center tw:justify-center tw:px-1',
  'tw:border-0 tw:bg-transparent tw:font-[inherit] tw:text-[0.875em] tw:whitespace-nowrap tw:tabular-nums tw:text-(--ui-muted)',
  'tw:hover:bg-(--ui-hover) tw:aria-[current]:bg-(--ui-active) tw:aria-[current]:font-bold tw:aria-[current]:text-(--ui-active-text)',
  'tw:outline-none',
  listFocusRingClasses,
  listRowRadius,
]

function labelOf(section: UiScrollSection): string {
  return section.shortLabel ?? section.label
}
// Digits are equally wide, so a year of days comes down to a few texts
const widthTexts = computed(
  () =>
    new Set(
      props.sections.map((section) => labelOf(section).replace(/\d/g, '0')),
    ),
)

const strip = useTemplateRef('strip')
const firstSlot = useTemplateRef<HTMLElement[]>('firstSlot')

const jumped = ref<number | null>(null)
const current = computed(() =>
  currentSection(props.sections, props.visible, jumped.value),
)

const slots = ref(Infinity)
const shown = computed(() =>
  sampleSections(
    props.sections.length,
    Math.min(slots.value, props.sections.length),
    current.value,
  ),
)

function measureSlots() {
  const available = strip.value?.parentElement?.clientHeight
  const height = firstSlot.value?.[0]?.offsetHeight
  if (available && height) slots.value = Math.floor(available / height)
}
useResizeObserver(
  () => [strip.value?.parentElement, firstSlot.value?.[0]],
  measureSlots,
)

const focusedSlot = ref<number | null>(null)
const tabStop = computed(() =>
  Math.min(
    focusedSlot.value ?? Math.max(0, shown.value.indexOf(current.value)),
    shown.value.length - 1,
  ),
)

function jumpTo(position: number) {
  const section = props.sections[position]
  if (!section) return
  jumped.value = position
  emit('jump', section.index, section)
}

// A press focuses a button too, but must not keep a floating strip open
const keyboardFocus = ref(false)
function onFocus(slot: number, event: FocusEvent) {
  focusedSlot.value = slot
  keyboardFocus.value = (event.target as HTMLElement).matches(':focus-visible')
}

function onKeydown(event: KeyboardEvent) {
  if (event.altKey || event.ctrlKey || event.metaKey) return
  const slot = rovingIndex(tabStop.value, shown.value.length, event.key)
  if (slot === null) return
  event.preventDefault()
  focusedSlot.value = slot
  void nextTick(() => strip.value?.querySelectorAll('button')[slot]?.focus())
}

function onFocusout(event: FocusEvent) {
  if (!strip.value?.contains(event.relatedTarget as Node | null)) {
    focusedSlot.value = null
    keyboardFocus.value = false
  }
}

const dragged = shallowRef<{ position: number; top: number } | null>(null)
let stopDrag: (() => void) | undefined

function endDrag() {
  stopDrag?.()
  stopDrag = undefined
  dragged.value = null
}

function dragTo(y: number) {
  const box = strip.value?.getBoundingClientRect()
  if (!box?.height) return
  const offset = Math.min(Math.max(y - box.top, 0), box.height)
  const count = props.sections.length
  const position = Math.min(
    count - 1,
    Math.floor((offset / box.height) * count),
  )
  const top = offset + strip.value!.offsetTop
  if (dragged.value?.position !== position) jumpTo(position)
  dragged.value = { position, top }
}

function onPointerdown(event: PointerEvent) {
  if (event.button !== 0 || !strip.value) return
  endDrag()
  stopDrag = bindDrag(strip.value, event, {
    threshold: dragThreshold,
    onMove: ({ y }) => dragTo(y),
    onEnd: endDrag,
  })
}

const scrollbarEdge = 20
const hideDelay = { hover: 300, scroll: 1500 }

const root = useTemplateRef('root')
const near = ref(false)
const revealed = computed(
  () => near.value || keyboardFocus.value || dragged.value !== null,
)
let hideTimer: ReturnType<typeof setTimeout> | undefined

function show() {
  clearTimeout(hideTimer)
  hideTimer = undefined
  near.value = true
}
function hideAfter(delay: number) {
  hideTimer ??= setTimeout(() => {
    hideTimer = undefined
    near.value = false
  }, delay)
}

const container = computed(() =>
  props.floating ? root.value?.parentElement : null,
)
useEventListener(container, 'pointermove', (event: PointerEvent) => {
  if (event.pointerType === 'touch' || !root.value || !container.value) return
  const box = container.value.getBoundingClientRect()
  const rtl = isRTL(container.value)
  const distance = rtl ? event.clientX - box.left : box.right - event.clientX
  // Once shown, the strip itself and the gap to the scrollbar count as well
  const strip = root.value.getBoundingClientRect()
  const reach = rtl ? strip.right - box.left : box.right - strip.left
  if (distance <= (near.value ? reach : scrollbarEdge)) show()
  else if (near.value) hideAfter(hideDelay.hover)
})
useEventListener(container, 'pointerleave', (event: PointerEvent) => {
  if (event.pointerType !== 'touch') hideAfter(hideDelay.hover)
})

const cannotHover = useMediaQuery('(hover: none)')
watch(
  () => props.visible,
  (_, before) => {
    if (!props.floating || !cannotHover.value || !before) return
    show()
    hideAfter(hideDelay.scroll)
  },
)
onBeforeUnmount(() => clearTimeout(hideTimer))

// Positions of before no longer apply
watch(
  () => props.sections,
  () => {
    jumped.value = null
    endDrag()
  },
)
onBeforeUnmount(endDrag)
</script>
