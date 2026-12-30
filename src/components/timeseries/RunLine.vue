<template>
  <div
    :aria-busy="runs.length === 0"
    class="tw:@container tw:relative tw:shrink-0 tw:text-on-surface tw:text-(length:--ui-font-size)"
    :class="
      room === undefined ? 'tw:border-b tw:border-border tw:bg-surface' : ''
    "
    data-testid="run-line"
  >
    <RunLineRow
      :runs="runs"
      :missing-picks="missingPicks"
      :now="now"
      :newer-run="newerRun"
      :previous-run="previousRun"
      :comparison="comparison"
      :level="level"
      :wide="isWide"
      :show-index="showIndex"
      :in-bar="isInBar"
      @open-task-overview="emit('open-task-overview')"
      @toggle-previous-run="emit('toggle-previous-run')"
      @toggle-comparison="emit('toggle-comparison')"
    />
    <!--
      A copy that nobody sees or reads, to find out what fits. The row that
      is shown only changes when another level fits, so its list stays open
      and focus stays where it is.
    -->
    <div
      ref="probe"
      aria-hidden="true"
      inert
      class="tw:invisible tw:absolute tw:inset-x-0 tw:top-0 tw:h-0 tw:overflow-hidden"
      :style="
        room === undefined ? undefined : { width: `${room}px`, left: 'auto' }
      "
    >
      <RunLineRow
        :runs="runs"
        :missing-picks="missingPicks"
        :now="now"
        :newer-run="newerRun"
        :previous-run="previousRun"
        :comparison="comparison"
        :level="probeLevel"
        :wide="isProbeWide"
        :show-index="showIndex"
        :in-bar="isInBar"
        :class="isFitting ? '' : 'tw:w-max'"
        probe
      />
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * One line that says which runs a time series window shows: name of the
 * workflow or model, T0, age and whether the run is current. Shows the
 * newest and the oldest run; the others are in a list behind "+2 runs". The
 * button to the list says when a run in it is not current.
 *
 * The line shows as much as fits. A copy of the row that is not shown
 * starts with everything and takes one step back as long as its content is
 * wider than the line, see `RunLineLevel`. A row and its entries cut off
 * what does not fit, so parts are never drawn over each other; the steps
 * back see to it that nothing is cut off.
 *
 * In a low window it is in the toolbar of the window, next to the title, when
 * both fit: it tells the toolbar how much room it needs. There it shows what
 * fits in the room that the toolbar has for it, and takes no more than that.
 *
 * Without runs it keeps its height, so the window does not move when the
 * runs arrive.
 */
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  useTemplateRef,
  watch,
} from 'vue'
import { useResizeObserver } from '@vueuse/core'
import { useI18n } from 'vue-i18n'
import { useWindowBar } from '@/components/general/windowBar'
import type { DisplayRun } from '@/lib/runs/displayRuns'
import type { MissingPick } from '@/lib/runs/missingPicks'
import RunLineRow from './RunLineRow.vue'
import type { PreviousRunMessage } from '@/services/usePreviousRun'
import { RunLineLevel as Level } from './runLineLevel'

const props = defineProps<{
  /** The newest first */
  runs: DisplayRun[]
  /** The picks that the display shows nothing of */
  missingPicks?: MissingPick[]
  now: Date
  /** A newer run of a shown workflow that has not finished */
  newerRun?: { hint: string } | null
  /** The switch that picks the previous run, when there can be one */
  previousRun?: {
    isOn: boolean
    isBusy?: boolean
    message?: PreviousRunMessage
  } | null
  /** The switch for the comparison of the runs, when there is one */
  comparison?: { isOn: boolean } | null
  /**
   * The display has series of more than one run, also when the line shows
   * one of them. That one then keeps its index, so it is not read as the
   * only run.
   */
  severalRuns?: boolean
}>()
const emit = defineEmits<{
  'open-task-overview': []
  'toggle-previous-run': []
  'toggle-comparison': []
}>()

const { locale } = useI18n()
const showIndex = computed(() => props.severalRuns || props.runs.length > 1)

const { isOpen: isInBar, room, line: barLine } = useWindowBar()
onBeforeUnmount(() => (barLine.value = undefined))

const probe = useTemplateRef<HTMLElement>('probe')
const probeRow = () => probe.value?.firstElementChild as HTMLElement | null
const level = ref<number>(Level.Full)
const probeLevel = ref<number>(Level.Full)
// The switches are further apart where that costs nothing of the line
const isWide = ref(false)
const isProbeWide = ref(false)
// While measuring the copy is as wide as the line. In between it is as wide
// as all of its content, to see when the width of a text changes.
const isFitting = ref(false)
let contentWidth = -1

let fits = 0
/** Finds the first level at which the content is not wider than the line. */
async function fit(): Promise<void> {
  const current = ++fits
  isFitting.value = true
  isProbeWide.value = false
  let fitting: number = Level.Wrap
  for (let next: number = Level.Full; next <= Level.Wrap; next++) {
    probeLevel.value = next
    await nextTick()
    const element = probeRow()
    // A later call took over, or the line is gone
    if (current !== fits || !element) return
    if (!isTooWide(element)) {
      fitting = next
      break
    }
  }
  const isWideFitting = await fitsWide()
  if (current !== fits) return
  level.value = fitting
  isWide.value = isWideFitting
  isFitting.value = false
  const minWidth = isInBar.value ? await measure(Level.Compact) : 0
  const shownWidth = isInBar.value ? await measure(fitting, isWideFitting) : 0
  const width = await measure(Level.Full)
  if (current !== fits) return
  contentWidth = width
  tellBar(shownWidth, minWidth)
}

/** Whether there is room between the switches at the level that fits */
async function fitsWide(): Promise<boolean> {
  const height = probeRow()?.offsetHeight
  isProbeWide.value = true
  await nextTick()
  const element = probeRow()
  // In more than one line it always fits, but it can take a line more
  return !!element && !isTooWide(element) && element.offsetHeight === height
}

/** How wide the row is with all of its content at a level */
async function measure(ofLevel: number, wide = false): Promise<number> {
  probeLevel.value = ofLevel
  isProbeWide.value = wide
  await nextTick()
  return probeRow()?.offsetWidth ?? -1
}

function tellBar(width: number, minWidth: number): void {
  // A pixel more, as these are rounded
  const next = isInBar.value
    ? {
        width: Math.min(width + 1, room.value ?? Infinity),
        minWidth: minWidth + 1,
      }
    : undefined
  if (
    next?.width !== barLine.value?.width ||
    next?.minWidth !== barLine.value?.minWidth
  ) {
    barLine.value = next
  }
}

/** The text of the row, or an entry that had to give way to the rest of it. */
function isTooWide(row: HTMLElement): boolean {
  const text = row.querySelector(':scope > [data-run-text]')!
  const entries = text.querySelectorAll(':scope > [data-run-entry]')
  return [text, ...entries].some((part) => part.scrollWidth > part.clientWidth)
}

let width = -1
useResizeObserver(probe, ([entry]) => {
  if (entry.contentRect.width === width) return
  width = entry.contentRect.width
  void fit()
})
// The width of the content: another font that arrives late, another density
useResizeObserver(probeRow, () => {
  if (isFitting.value || probeRow()?.offsetWidth === contentWidth) return
  void fit()
})
watch(
  [
    () => props.runs,
    () => props.missingPicks,
    () => props.now,
    () => props.newerRun,
    () => !!props.previousRun,
    () => !!props.comparison,
    locale,
    isInBar,
    room,
  ],
  fit,
  { flush: 'post' },
)
onMounted(() => {
  void fit()
  void document.fonts?.ready.then(fit)
})
</script>
