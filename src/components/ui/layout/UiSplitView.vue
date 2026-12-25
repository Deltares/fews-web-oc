<template>
  <Resizable
    ref="root"
    data-name="ui-split-view"
    class="tw:h-full tw:w-full tw:min-w-0"
    :layout="layout"
    @layout-change="onLayoutChange"
    @layout-commit="onLayoutCommit"
    @pointerdown.capture="escaped = false"
  >
    <ResizablePanel
      :min-size="both ? `${mainLimit}px` : undefined"
      class="tw:relative tw:overflow-hidden"
      :class="open && expanded && 'tw:hidden'"
    >
      <SlotScope><slot /></SlotScope>
    </ResizablePanel>
    <ResizableHandle
      v-if="both"
      data-name="ui-split-handle"
      :aria-label="label"
      :class="splitHandleClasses"
      @dblclick="reset"
    >
      <span aria-hidden="true" :class="splitGripClasses" />
    </ResizableHandle>
    <ResizablePanel
      :min-size="both ? `${minSide}px` : undefined"
      :inert="!open"
      class="tw:relative tw:overflow-hidden"
    >
      <SlotScope><slot name="side" /></SlotScope>
    </ResizablePanel>
  </Resizable>
</template>

<script setup lang="ts">
/**
 * Main content with a side at its end, and a handle between them to resize
 * both (the ui-sdk.dev Resizable). The handle drags, takes the arrow keys
 * (with Shift for larger steps), Home and End; Escape cancels a drag and a
 * double-click goes back to `defaultSize`.
 *
 * v-model:size is the width of the side that the user chose, null without a
 * choice. It changes when the drag or the key ends, so it can be stored as
 * is. With `unit="px"` the side keeps its width when the window changes
 * size, with `%` its share. While there is no room for the size the split
 * shows less, but keeps the choice.
 *
 * The main content keeps `preferredMain` when the side then still has its
 * `minSide`, for content that needs that room; else only `minMain` counts.
 *
 * `open` shows the side; `expanded` gives it all the room, for small screens
 * and to maximize it. Both slots always render, so give the side a `v-if`
 * when its content must go with it.
 */
import {
  computed,
  ref,
  useTemplateRef,
  watch,
  type ComponentPublicInstance,
} from 'vue'
import { unrefElement, useElementSize, useEventListener } from '@vueuse/core'
import {
  Resizable,
  ResizableHandle,
  ResizablePanel,
  type ResizableLayoutChangeDetails,
  type ResizableLayoutCommitDetails,
} from '@ui-sdk/vue/resizable'
import SlotScope from './SlotScope.vue'
import {
  chosenSize,
  leastMain,
  sidePercentage,
  sizeOfPercentage,
} from './splitView'

const props = withDefaults(
  defineProps<{
    /** The accessible name of the handle, like "Resize side panel" */
    label: string
    /** In `unit` */
    defaultSize: number
    unit?: 'px' | '%'
    open?: boolean
    expanded?: boolean
    /** In px */
    minMain?: number
    minSide?: number
    preferredMain?: number
  }>(),
  {
    unit: 'px',
    open: true,
    expanded: false,
    minMain: 240,
    minSide: 280,
    preferredMain: undefined,
  },
)
const size = defineModel<number | null>('size', { default: null })

const splitHandleClasses = [
  'tw:group tw:relative tw:z-[5] tw:w-px tw:bg-(--ui-split-seam,var(--ui-border)) tw:outline-none',
  // The line grows over the panels, so nothing moves on hover
  'tw:before:absolute tw:before:inset-y-0 tw:before:-inset-x-px tw:before:bg-(--ui-brand) tw:before:opacity-0',
  'tw:before:transition-opacity tw:motion-reduce:before:transition-none',
  'tw:data-hovering:before:opacity-100 tw:data-dragging:before:opacity-100 tw:focus-visible:before:opacity-100',
].join(' ')

// A finger can't hover to find the line, so on touch screens the grip shows
const splitGripClasses = [
  'tw:absolute tw:top-1/2 tw:left-1/2 tw:h-8 tw:w-1.5 tw:-translate-1/2 tw:rounded-full',
  'tw:border tw:border-solid tw:border-(--ui-surface) tw:bg-(--ui-muted) tw:opacity-0 tw:pointer-coarse:opacity-100',
  'tw:group-data-hovering:bg-(--ui-brand) tw:group-data-hovering:opacity-100',
  'tw:group-data-dragging:bg-(--ui-brand) tw:group-data-dragging:opacity-100',
  'tw:group-focus-visible:bg-(--ui-brand) tw:group-focus-visible:opacity-100',
].join(' ')

const both = computed(() => props.open && !props.expanded)

const root = useTemplateRef<ComponentPublicInstance>('root')
const { width } = useElementSize(root)

/**
 * Measures now instead of when the browser reports the new size. For a parent
 * that changes the width of the split together with its side: the content then
 * resizes once.
 */
function measure() {
  const element = unrefElement(root)
  if (element) width.value = element.getBoundingClientRect().width
}
defineExpose({ measure })

/** What the panels share: all but the 1px of the handle */
const space = computed(() => Math.max(0, width.value - (both.value ? 1 : 0)))

const mainLimit = computed(() =>
  leastMain({
    space: space.value,
    minMain: props.minMain,
    minSide: props.minSide,
    preferredMain: props.preferredMain,
  }),
)

const settled = computed(() =>
  sidePercentage({
    space: space.value,
    size: chosenSize(size.value, props.defaultSize),
    unit: props.unit,
    minMain: mainLimit.value,
    minSide: props.minSide,
  }),
)
/** The percentage during a drag or while a key is down */
const moving = ref<number>()

const side = computed(() => {
  if (!props.open) return 0
  if (props.expanded) return 100
  return moving.value ?? settled.value
})
const layout = computed(() => [100 - side.value, side.value])

watch([size, () => props.defaultSize, both, space], () => {
  moving.value = undefined
})

// Escape cancels a drag. The library then goes back to the percentages of its
// start, which are wrong if the window changed since, and does not tell that
// it was cancelled. It stops the event on the document, so listen before that.
let escaped = false
useEventListener(
  'keydown',
  (event) => {
    if (event.key === 'Escape') escaped = true
  },
  { capture: true },
)

function onLayoutChange(next: number[], details: ResizableLayoutChangeDetails) {
  // Only the user moves the handle. The percentages of a new window size are
  // worked out here, and the reset is ours: the library goes back to the
  // layout of the first render instead of the default.
  if (details.reason !== 'drag' && details.reason !== 'step-key') {
    details.cancel()
    return
  }
  if (!both.value) return
  const cancelled = details.reason === 'drag' && escaped
  moving.value = cancelled ? undefined : next[1]
}

function onLayoutCommit(
  committed: number[],
  details: ResizableLayoutCommitDetails,
) {
  if (details.reason === 'drag' && escaped) return
  // Closed or maximized during a drag: not a size that the user chose
  if (!both.value) return
  size.value = sizeOfPercentage(committed[1], {
    space: space.value,
    unit: props.unit,
  })
  moving.value = undefined
}

function reset() {
  moving.value = undefined
  size.value = null
}
</script>
