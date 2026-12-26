<template>
  <div class="datetime-slider__snapshot-strip tw:mb-1" style="margin-top: -7px">
    <div class="datetime-slider__snapshot-times-wrapper">
      <div class="datetime-slider__snapshot-center-line"></div>
      <div
        ref="snapshotViewport"
        class="datetime-slider__snapshot-times"
        :class="{ 'is-dragging': snapshotIsDragging }"
        @scroll="onSnapshotScroll"
        @wheel="onSnapshotWheel"
        @pointerdown="onSnapshotPointerDown"
        @pointermove="onSnapshotPointerMove"
        @pointerup="onSnapshotPointerUp"
        @pointercancel="onSnapshotPointerUp"
      >
        <div
          class="datetime-slider__snapshot-spacer"
          :style="{ width: `${snapshotLeftPadding}px` }"
        ></div>
        <div
          v-for="frame in visibleSnapshotFrames"
          :key="frame.time.toISOString()"
          class="datetime-slider__snapshot-frame"
          :class="{
            'datetime-slider__snapshot-frame--selected':
              frame.index === selectedSnapshotIndex,
            'datetime-slider__snapshot-frame--empty': !frame.hasImage,
          }"
        >
          <button
            v-if="frame.hasImage"
            type="button"
            class="datetime-slider__snapshot-select-button"
            :aria-label="`Select snapshot at ${formatSnapshotTime(frame.time)}`"
            :aria-pressed="frame.index === selectedSnapshotIndex"
            @click.stop="selectSnapshotFrame(frame.time)"
          >
            <img
              v-if="getResolvedSnapshotImageUrl(frame.url)"
              class="datetime-slider__snapshot-image"
              :src="getResolvedSnapshotImageUrl(frame.url)"
              :alt="`Snapshot at ${formatSnapshotTime(frame.time)}`"
              loading="lazy"
              draggable="false"
            />
            <span
              v-else
              class="datetime-slider__snapshot-image datetime-slider__snapshot-image--empty"
              aria-hidden="true"
            ></span>
            <span
              v-if="
                frame.hasTimeMismatch && getResolvedSnapshotImageUrl(frame.url)
              "
              class="datetime-slider__snapshot-image-mismatch-overlay"
              aria-hidden="true"
            ></span>
            <span
              class="datetime-slider__snapshot-label"
              :class="{
                'datetime-slider__snapshot-label--day-transition':
                  frame.showsDate,
              }"
              :datetime="frame.time.toISOString()"
            >
              <span
                v-if="frame.showsDate"
                class="datetime-slider__snapshot-label-date"
                >{{ formatSnapshotDay(frame.time) }}</span
              >
              <span>{{ formatSnapshotChip(frame.time) }}</span>
            </span>
          </button>
          <template v-else>
            <div
              class="datetime-slider__snapshot-image datetime-slider__snapshot-image--empty"
              aria-hidden="true"
            ></div>
            <span
              class="datetime-slider__snapshot-label"
              :class="{
                'datetime-slider__snapshot-label--day-transition':
                  frame.showsDate,
              }"
              :datetime="frame.time.toISOString()"
            >
              <span
                v-if="frame.showsDate"
                class="datetime-slider__snapshot-label-date"
                >{{ formatSnapshotDay(frame.time) }}</span
              >
              <span>{{ formatSnapshotChip(frame.time) }}</span>
            </span>
          </template>
        </div>
        <div
          class="datetime-slider__snapshot-spacer"
          :style="{ width: `${snapshotRightPadding}px` }"
        ></div>
      </div>
    </div>
    <UiIconButton
      class="datetime-slider__snapshot-close"
      size="sm"
      variant="text"
      icon="mdi-close"
      label="Close snapshots"
      @click.stop="emit('close')"
    />
  </div>
</template>

<script setup lang="ts">
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import { ref, computed, watch, nextTick, onMounted, onUnmounted } from 'vue'
import type { LngLatBounds } from 'maplibre-gl'
import type { AnimatedRasterLayerOptions } from '@/components/wms/AnimatedRasterLayer.vue'
import {
  type GetMapFilter,
  WMSProvider,
  type BoundingBox,
} from '@deltares/fews-wms-requests'
import { clamp } from '@/lib/utils/math'
import { createTransformRequestFn } from '@/lib/requests/transformRequest'
import { toMercator } from '@turf/projection'
import { point } from '@turf/helpers'
import { useI18n } from 'vue-i18n'
import { useDisplayDateFormat } from '@/services/useDisplayDateFormat'
import { toDisplayDateTime } from '@/lib/date/timeZone'
import { configManager } from '@/services/application-config'
import { findUsefulBox } from '@/lib/map/extent'
import { useMap } from '@/services/useMap'
import { convertBoundingBoxToLngLatBounds } from '@/services/useWms'
import { getFilterFromLayerOptions } from '@/lib/map'
import { type DateBoundaryUnit, getDateBoundaryUnit } from '@/lib/date'

interface Props {
  times?: Date[]
  selectedDate?: Date
  boundingBox?: BoundingBox
  layerOptions?: AnimatedRasterLayerOptions
}

const props = defineProps<Props>()

const emit = defineEmits<{
  (e: 'update:selectedDate', date: Date): void
  (e: 'close'): void
}>()

const snapshotViewport = ref<HTMLElement>()
const snapshotScrollLeft = ref(0)
const snapshotViewportWidth = ref(0)
const snapshotIntervalIndex = ref(0)
const animateNextSnapshotCentering = ref(false)
const snapshotIsDragging = ref(false)
const snapshotResolvedImageUrls = ref<Record<string, string>>({})
let snapshotDragStartClientX = 0
let snapshotDragStartScrollLeft = 0
let snapshotDragDistance = 0
let snapshotWheelRemainderPx = 0
let snapshotZoomRemainderPx = 0
let snapshotGestureScale = 1
const SNAPSHOT_DRAG_CLICK_THRESHOLD_PX = 4
let snapshotResizeObserver: ResizeObserver | undefined
const snapshotImageFetches = new Map<string, Promise<void>>()
const snapshotFailedImageUrls = new Set<string>()
let snapshotActiveImageUrls = new Set<string>()
let snapshotIsUnmounted = false

const SNAPSHOT_FRAME_WIDTH = 96
const SNAPSHOT_FRAME_GAP = 0
const SNAPSHOT_FRAME_STRIDE = SNAPSHOT_FRAME_WIDTH + SNAPSHOT_FRAME_GAP
const SNAPSHOT_OVERSCAN = 6
const WHEEL_DELTA_LINE_PX = 16
// Wheel distance per zoom step, a mouse wheel notch gives one step while
// trackpads, which send many small deltas, need a longer swipe
const ZOOM_STEP_WHEEL_PX = 40
// Pinch distance per zoom step, pinches give small wheel deltas
const ZOOM_STEP_PINCH_PX = 10
// Safari pinch scale factor per zoom step
const ZOOM_STEP_GESTURE_SCALE = 1.25
const MS_PER_MINUTE = 60 * 1000
const SNAPSHOT_INTERVAL_MINUTES_OPTIONS = [
  1, 2, 5, 10, 15, 30, 60, 120, 180, 360, 720, 1440,
]

const baseUrl = configManager.get('VITE_FEWS_WEBSERVICES_URL')
const wmsUrl = `${baseUrl}/wms`
const wmsProvider = new WMSProvider(wmsUrl)
const transformSnapshotRequest = createTransformRequestFn()

const layerTimeStepMs = computed(() => {
  const times = props.times
  if (!times || times.length < 2) {
    return SNAPSHOT_INTERVAL_MINUTES_OPTIONS[0] * MS_PER_MINUTE
  }

  const sortedTimes = times
    .map((time) => time.getTime())
    .sort((left, right) => left - right)

  let smallestStepMs = Number.POSITIVE_INFINITY
  for (let index = 1; index < sortedTimes.length; index += 1) {
    const stepMs = sortedTimes[index] - sortedTimes[index - 1]
    if (stepMs > 0 && stepMs < smallestStepMs) {
      smallestStepMs = stepMs
    }
  }

  if (!Number.isFinite(smallestStepMs)) {
    return SNAPSHOT_INTERVAL_MINUTES_OPTIONS[0] * MS_PER_MINUTE
  }

  return smallestStepMs
})

const snapshotIntervalOptionsMs = computed(() => {
  const optionsMs = SNAPSHOT_INTERVAL_MINUTES_OPTIONS.map(
    (minutes) => minutes * MS_PER_MINUTE,
  ).filter((intervalMs) => intervalMs >= layerTimeStepMs.value)

  if (optionsMs.length === 0) {
    return [layerTimeStepMs.value]
  }

  return optionsMs
})

const snapshotIntervalMs = computed(
  () =>
    snapshotIntervalOptionsMs.value[snapshotIntervalIndex.value] ??
    snapshotIntervalOptionsMs.value[0],
)

const snapshotTimelineTimes = computed(() => {
  const times = props.times
  if (!times?.length) return []

  const rangeStart = times[0]
  const rangeEnd = times.at(-1)
  if (!rangeEnd) return []

  const dayStartMs = toDisplayDateTime(rangeStart).startOf('day').toMillis()
  const firstLayerOffsetMs = rangeStart.getTime() - dayStartMs
  const alignsWithDayStart = firstLayerOffsetMs % snapshotIntervalMs.value === 0
  const originMs = alignsWithDayStart ? dayStartMs : rangeStart.getTime()

  const alignedStart = getAlignedTimeOnOrBefore(
    rangeStart,
    snapshotIntervalMs.value,
    originMs,
  )
  const alignedEnd = getAlignedTimeOnOrBefore(
    rangeEnd,
    snapshotIntervalMs.value,
    originMs,
  )
  const timeline: Date[] = []

  for (
    let currentTimeMs = alignedStart.getTime();
    currentTimeMs <= alignedEnd.getTime();
    currentTimeMs += snapshotIntervalMs.value
  ) {
    timeline.push(new Date(currentTimeMs))
  }

  return timeline
})

const selectedSnapshotIndex = computed(() => {
  if (!snapshotTimelineTimes.value.length || !props.selectedDate) {
    return -1
  }

  const timelineStartMs = snapshotTimelineTimes.value[0].getTime()
  const relativeIntervals =
    (props.selectedDate.getTime() - timelineStartMs) / snapshotIntervalMs.value

  return clamp(
    Math.floor(relativeIntervals),
    0,
    Math.max(snapshotTimelineTimes.value.length - 1, 0),
  )
})

const visibleSnapshotRange = computed(() => {
  const total = snapshotTimelineTimes.value.length
  if (!total) return { start: 0, end: 0 }

  const scrollWithoutEdgePadding = Math.max(
    snapshotScrollLeft.value - snapshotEdgePadding.value,
    0,
  )
  const firstVisibleIndex = Math.floor(
    scrollWithoutEdgePadding / SNAPSHOT_FRAME_STRIDE,
  )
  const visibleCount = Math.ceil(
    snapshotViewportWidth.value / SNAPSHOT_FRAME_STRIDE,
  )

  const start = Math.max(firstVisibleIndex - SNAPSHOT_OVERSCAN, 0)
  const end = Math.min(start + visibleCount + SNAPSHOT_OVERSCAN * 2, total)
  return { start, end }
})

const snapshotEdgePadding = computed(() =>
  Math.max(snapshotViewportWidth.value / 2, 0),
)

const snapshotLeftPadding = computed(
  () =>
    snapshotEdgePadding.value +
    visibleSnapshotRange.value.start * SNAPSHOT_FRAME_STRIDE,
)

const snapshotRightPadding = computed(() => {
  const total = snapshotTimelineTimes.value.length
  return Math.max(
    0,
    snapshotEdgePadding.value +
      (total - visibleSnapshotRange.value.end) * SNAPSHOT_FRAME_STRIDE,
  )
})

// Without a useful box: what the map shows when the strip opens. Not each move
// asks for all pictures again.
const { map } = useMap()
const startView = map?.getBounds()

const snapshotFrames = computed(() => {
  const nodeBox =
    props.boundingBox && convertBoundingBoxToLngLatBounds(props.boundingBox)
  const bounds =
    findUsefulBox([nodeBox, props.layerOptions?.bbox]) ?? startView
  if (!bounds) return []

  const snapshotBbox = getMercatorBboxFromBounds(bounds)
  const availableTimes = props.times ?? []
  const availableStartTime = props.times?.[0]
  const availableEndTime = props.times?.at(-1)
  const availableTimeMsSet = new Set(
    availableTimes.map((time) => time.getTime()),
  )

  return snapshotTimelineTimes.value.map((time, timelineIndex) => {
    const prevTime =
      timelineIndex > 0
        ? snapshotTimelineTimes.value[timelineIndex - 1]
        : undefined
    const dateTime = toDisplayDateTime(time)
    const isDayTransition =
      prevTime === undefined ||
      !toDisplayDateTime(prevTime).hasSame(dateTime, 'day')
    // At midnight, the chip itself shows the date
    const showsDate = isDayTransition && dateTime.hour !== 0

    const isInAvailableRange =
      availableStartTime !== undefined &&
      availableEndTime !== undefined &&
      time.getTime() >= availableStartTime.getTime() &&
      time.getTime() <= availableEndTime.getTime()

    const isLeadingFallbackFrame =
      timelineIndex === 0 &&
      availableStartTime !== undefined &&
      time.getTime() < availableStartTime.getTime()

    const hasImage = isInAvailableRange || isLeadingFallbackFrame
    const requestTime = isLeadingFallbackFrame ? availableStartTime : time
    const hasTimeMismatch = hasImage && !availableTimeMsSet.has(time.getTime())

    return {
      index: timelineIndex,
      time,
      isDayTransition,
      showsDate,
      hasImage,
      hasTimeMismatch,
      url: hasImage ? buildSnapshotGetMapUrl(requestTime, snapshotBbox) : '',
    }
  })
})

const allSnapshotFramesFitInViewport = computed(() => {
  if (snapshotViewportWidth.value <= 0) return false
  const totalFramesWidth =
    snapshotTimelineTimes.value.length * SNAPSHOT_FRAME_STRIDE
  return totalFramesWidth <= snapshotViewportWidth.value
})

const visibleSnapshotFrames = computed(() =>
  snapshotFrames.value.slice(
    visibleSnapshotRange.value.start,
    visibleSnapshotRange.value.end,
  ),
)

const layerStepPx = computed(() =>
  Math.max(
    (layerTimeStepMs.value / snapshotIntervalMs.value) * SNAPSHOT_FRAME_STRIDE,
    1,
  ),
)

const maxSelectableLayerStep = computed(() => {
  const timelineStart = snapshotTimelineTimes.value[0]
  const availableEndTime = props.times?.at(-1)
  if (!timelineStart || !availableEndTime) return 0

  return Math.max(
    0,
    Math.floor(
      (availableEndTime.getTime() - timelineStart.getTime()) /
        layerTimeStepMs.value,
    ),
  )
})

const { locale } = useI18n()
const { d } = useDisplayDateFormat()

function formatInDisplayTimeZone(time: Date, format: string): string {
  return toDisplayDateTime(time).toFormat(format, { locale: locale.value })
}

function formatSnapshotDay(time: Date): string {
  return d(time, 'day')
}

function formatSnapshotTime(time: Date): string {
  return d(time, 'time')
}

// A day is written as in the day labels, see formatSnapshotDay
const snapshotChipFormats: Record<Exclude<DateBoundaryUnit, 'day'>, string> = {
  second: ':ss',
  minute: 'HH:mm',
  hour: 'HH:mm',
  month: 'LLL',
  year: 'yyyy',
}

function formatSnapshotChip(time: Date): string {
  if (toDisplayDateTime(time).millisecond) {
    return formatInDisplayTimeZone(time, '.SSS')
  }
  const unit = getDateBoundaryUnit(time)
  return unit === 'day'
    ? formatSnapshotDay(time)
    : formatInDisplayTimeZone(time, snapshotChipFormats[unit])
}

function onSnapshotScroll(): void {
  if (!snapshotViewport.value) return
  snapshotScrollLeft.value = snapshotViewport.value.scrollLeft
}

function onSnapshotWheel(event: WheelEvent): void {
  const viewport = snapshotViewport.value
  if (!viewport) return

  // Trackpad pinches arrive as ctrl + wheel, zoom instead of the whole page
  if (event.ctrlKey) {
    event.preventDefault()
    snapshotWheelRemainderPx = 0
    zoomSnapshots(event.deltaY, ZOOM_STEP_PINCH_PX)
    return
  }

  if (!event.shiftKey) {
    snapshotZoomRemainderPx = 0
    const wheelDelta =
      Math.abs(event.deltaX) > Math.abs(event.deltaY)
        ? event.deltaX
        : event.deltaY
    if (wheelDelta === 0) return

    const deltaPx = getWheelDeltaPx(event, wheelDelta, viewport.clientWidth)
    // Keep scrolling aligned with real layer timesteps.
    snapshotWheelRemainderPx += deltaPx
    const layerSteps = Math.trunc(snapshotWheelRemainderPx / layerStepPx.value)
    if (layerSteps === 0) return

    event.preventDefault()
    const maxSelectableScrollLeft = getMaxSelectableScrollLeft(viewport)
    const currentLayerStepIndex = Math.round(
      viewport.scrollLeft / layerStepPx.value,
    )
    const maxLayerStepIndex = Math.floor(
      maxSelectableScrollLeft / layerStepPx.value,
    )
    const nextLayerStepIndex = clamp(
      currentLayerStepIndex + layerSteps,
      0,
      maxLayerStepIndex,
    )
    const nextScrollLeft = nextLayerStepIndex * layerStepPx.value
    viewport.scrollLeft = nextScrollLeft
    snapshotWheelRemainderPx -= layerSteps * layerStepPx.value
    return
  }

  snapshotWheelRemainderPx = 0
  // Zoom with shift + wheel. macOS turns vertical scrolling into horizontal
  // scrolling while shift is held, so use the dominant axis.
  const zoomDelta =
    Math.abs(event.deltaY) >= Math.abs(event.deltaX)
      ? event.deltaY
      : event.deltaX
  if (zoomDelta === 0) return
  event.preventDefault()
  zoomSnapshots(
    getWheelDeltaPx(event, zoomDelta, viewport.clientWidth),
    ZOOM_STEP_WHEEL_PX,
  )
}

/**
 * Zooms one interval step once the accumulated delta reaches the step size.
 * A positive delta zooms out, a negative delta zooms in.
 */
function zoomSnapshots(deltaPx: number, stepPx: number): void {
  snapshotZoomRemainderPx += deltaPx
  if (Math.abs(snapshotZoomRemainderPx) < stepPx) return
  const zoomOut = snapshotZoomRemainderPx > 0
  snapshotZoomRemainderPx = 0

  // If all frames are already visible, do not allow further zooming out.
  if (zoomOut && allSnapshotFramesFitInViewport.value) return

  const maxIntervalIndex = snapshotIntervalOptionsMs.value.length - 1
  snapshotIntervalIndex.value = zoomOut
    ? Math.min(snapshotIntervalIndex.value + 1, maxIntervalIndex)
    : Math.max(snapshotIntervalIndex.value - 1, 0)
}

// Safari reports trackpad pinches as gesture events instead of ctrl + wheel
interface SafariGestureEvent extends UIEvent {
  scale: number
}

function onSnapshotGestureStart(event: Event): void {
  event.preventDefault()
  snapshotGestureScale = 1
}

function onSnapshotGestureChange(event: Event): void {
  event.preventDefault()
  const { scale } = event as SafariGestureEvent
  const ratio = scale / snapshotGestureScale
  if (ratio >= ZOOM_STEP_GESTURE_SCALE) {
    snapshotGestureScale = scale
    zoomSnapshots(-ZOOM_STEP_PINCH_PX, ZOOM_STEP_PINCH_PX)
  } else if (ratio <= 1 / ZOOM_STEP_GESTURE_SCALE) {
    snapshotGestureScale = scale
    zoomSnapshots(ZOOM_STEP_PINCH_PX, ZOOM_STEP_PINCH_PX)
  }
}

function getWheelDeltaPx(
  event: WheelEvent,
  delta: number,
  viewportWidthPx: number,
): number {
  if (event.deltaMode === WheelEvent.DOM_DELTA_LINE) {
    return delta * WHEEL_DELTA_LINE_PX
  }
  if (event.deltaMode === WheelEvent.DOM_DELTA_PAGE) {
    return delta * viewportWidthPx
  }
  return delta
}

watch(snapshotIntervalOptionsMs, (options) => {
  if (options.length === 0) {
    snapshotIntervalIndex.value = 0
    return
  }

  const currentInterval = options[snapshotIntervalIndex.value]
  if (currentInterval !== undefined) return

  snapshotIntervalIndex.value = options.length - 1
})

watch(
  visibleSnapshotFrames,
  async (frames) => {
    const activeUrls = new Set(
      frames.filter((frame) => frame.hasImage).map((frame) => frame.url),
    )
    snapshotActiveImageUrls = activeUrls
    revokeUnusedSnapshotImageUrls(activeUrls)
    await Promise.all(
      Array.from(activeUrls, (url) => ensureSnapshotImageLoaded(url)),
    )
  },
  { immediate: true },
)

function selectSnapshotFrame(time: Date): void {
  if (snapshotDragDistance > SNAPSHOT_DRAG_CLICK_THRESHOLD_PX) return
  animateNextSnapshotCentering.value = true
  emit('update:selectedDate', time)
}

function onSnapshotPointerDown(event: PointerEvent): void {
  if (event.button !== 0) return
  const viewport = snapshotViewport.value
  if (!viewport) return

  snapshotIsDragging.value = true
  snapshotDragStartClientX = event.clientX
  snapshotDragStartScrollLeft = viewport.scrollLeft
  snapshotDragDistance = 0
}

function onSnapshotPointerMove(event: PointerEvent): void {
  if (!snapshotIsDragging.value) return
  const viewport = snapshotViewport.value
  if (!viewport) return

  const delta = snapshotDragStartClientX - event.clientX
  snapshotDragDistance = Math.abs(delta)
  if (
    snapshotDragDistance > SNAPSHOT_DRAG_CLICK_THRESHOLD_PX &&
    !viewport.hasPointerCapture(event.pointerId)
  ) {
    viewport.setPointerCapture(event.pointerId)
  }
  viewport.scrollLeft = clamp(
    snapshotDragStartScrollLeft + delta,
    0,
    getMaxSelectableScrollLeft(viewport),
  )
}

function onSnapshotPointerUp(event: PointerEvent): void {
  if (!snapshotIsDragging.value) return
  snapshotIsDragging.value = false
  const capturedViewport = snapshotViewport.value
  if (capturedViewport?.hasPointerCapture(event.pointerId)) {
    capturedViewport.releasePointerCapture(event.pointerId)
  }

  if (snapshotDragDistance <= SNAPSHOT_DRAG_CLICK_THRESHOLD_PX) return

  const viewport = snapshotViewport.value
  const timelineTimes = snapshotTimelineTimes.value
  const availableTimes = props.times
  if (!viewport || !timelineTimes.length || !availableTimes?.length) return

  // The center line sits at scrollLeft + viewportWidth/2, and the edge padding
  // equals viewportWidth/2, so the frame index under the center line is simply
  // scrollLeft / SNAPSHOT_FRAME_STRIDE.
  const layerStepIndex = clamp(
    Math.round(viewport.scrollLeft / layerStepPx.value),
    0,
    maxSelectableLayerStep.value,
  )
  const timelineStart = timelineTimes[0]
  if (!timelineStart) return
  const centeredTime = new Date(
    timelineStart.getTime() + layerStepIndex * layerTimeStepMs.value,
  )
  const closestSliderTime = getClosestTime(centeredTime, availableTimes)
  if (!closestSliderTime) return

  emit('update:selectedDate', closestSliderTime)
}

function getClosestTime(targetTime: Date, times: Date[]): Date | undefined {
  if (!times.length) return undefined

  let closestTime = times[0]
  let smallestDistance = Math.abs(closestTime.getTime() - targetTime.getTime())

  for (let index = 1; index < times.length; index += 1) {
    const candidateTime = times[index]
    const distance = Math.abs(candidateTime.getTime() - targetTime.getTime())
    if (distance < smallestDistance) {
      smallestDistance = distance
      closestTime = candidateTime
    }
  }

  return closestTime
}

function getResolvedSnapshotImageUrl(url: string): string {
  return snapshotResolvedImageUrls.value[url] ?? ''
}

async function ensureSnapshotImageLoaded(url: string): Promise<void> {
  if (
    !url ||
    snapshotResolvedImageUrls.value[url] ||
    snapshotFailedImageUrls.has(url)
  ) {
    return
  }

  const existingFetch = snapshotImageFetches.get(url)
  if (existingFetch) {
    await existingFetch
    return
  }

  const loadPromise = (async () => {
    try {
      const request = await transformSnapshotRequest(new Request(url))
      const response = await fetch(request)
      if (!response.ok) {
        throw new Error(
          `Snapshot request failed with status ${response.status}`,
        )
      }

      const objectUrl = URL.createObjectURL(await response.blob())
      if (snapshotIsUnmounted || !snapshotActiveImageUrls.has(url)) {
        URL.revokeObjectURL(objectUrl)
        return
      }

      snapshotResolvedImageUrls.value = {
        ...snapshotResolvedImageUrls.value,
        [url]: objectUrl,
      }
    } catch (error) {
      snapshotFailedImageUrls.add(url)
      console.error('Failed to load snapshot image', error)
    } finally {
      snapshotImageFetches.delete(url)
    }
  })()

  snapshotImageFetches.set(url, loadPromise)
  await loadPromise
}

function revokeSnapshotImageUrl(url: string): void {
  const objectUrl = snapshotResolvedImageUrls.value[url]
  if (!objectUrl) return

  URL.revokeObjectURL(objectUrl)
  const nextUrls = { ...snapshotResolvedImageUrls.value }
  delete nextUrls[url]
  snapshotResolvedImageUrls.value = nextUrls
}

function revokeUnusedSnapshotImageUrls(activeUrls: Set<string>): void {
  for (const url of Object.keys(snapshotResolvedImageUrls.value)) {
    if (!activeUrls.has(url)) {
      revokeSnapshotImageUrl(url)
    }
  }

  for (const url of Array.from(snapshotFailedImageUrls)) {
    if (!activeUrls.has(url)) {
      snapshotFailedImageUrls.delete(url)
    }
  }
}

function getAlignedTimeOnOrBefore(
  date: Date,
  intervalMs: number,
  originMs: number,
): Date {
  const elapsedMs = date.getTime() - originMs
  const steps = Math.floor(elapsedMs / intervalMs)
  return new Date(originMs + steps * intervalMs)
}

function getMaxSelectableScrollLeft(viewport: HTMLElement): number {
  const maxCenteredScrollLeft = maxSelectableLayerStep.value * layerStepPx.value
  const maxContentScrollLeft = Math.max(
    viewport.scrollWidth - viewport.clientWidth,
    0,
  )
  return Math.min(maxCenteredScrollLeft, maxContentScrollLeft)
}

function updateSnapshotViewportMetrics(): void {
  if (!snapshotViewport.value) return
  snapshotViewportWidth.value = snapshotViewport.value.clientWidth
  snapshotScrollLeft.value = snapshotViewport.value.scrollLeft
}

function centerSnapshotAroundSelectedTime(animate = false): void {
  if (!snapshotViewport.value) return
  if (!snapshotTimelineTimes.value.length || !props.selectedDate) return

  const timelineStartMs = snapshotTimelineTimes.value[0].getTime()
  const relativeIntervals =
    (props.selectedDate.getTime() - timelineStartMs) / snapshotIntervalMs.value
  const selectedFrameOffsetPx = relativeIntervals * SNAPSHOT_FRAME_STRIDE
  const targetCenter = snapshotEdgePadding.value + selectedFrameOffsetPx
  const desiredScrollLeft = Math.max(
    targetCenter - snapshotViewportWidth.value / 2,
    0,
  )
  const maxScrollLeft = Math.max(
    snapshotViewport.value.scrollWidth - snapshotViewport.value.clientWidth,
    0,
  )
  const nextScrollLeft = Math.min(desiredScrollLeft, maxScrollLeft)

  if (animate) {
    snapshotViewport.value.scrollTo({
      left: nextScrollLeft,
      behavior: 'smooth',
    })
    snapshotScrollLeft.value = nextScrollLeft
    return
  }

  snapshotViewport.value.scrollLeft = nextScrollLeft
  snapshotScrollLeft.value = snapshotViewport.value.scrollLeft
}

function buildSnapshotGetMapUrl(time: Date, bbox: number[]): string {
  if (!props.layerOptions) return ''

  const filter: GetMapFilter = {
    ...getFilterFromLayerOptions(props.layerOptions),
    bbox: `${bbox}`,
    height: 60,
    width: 96,
    time: time.toISOString(),
  }

  const url = wmsProvider.getMapUrl(filter)
  return url.toString()
}

/** In the metres of EPSG:3857 */
const WORLD_SIZE = 2 * 20037508.342789244

function getMercatorBboxFromBounds(bounds: LngLatBounds): number[] {
  const sw = toMercator(point(bounds.getSouthWest().toArray()))
  const ne = toMercator(point(bounds.getNorthEast().toArray()))
  const [west, south] = sw.geometry.coordinates
  const [east, north] = ne.geometry.coordinates
  // Across the date line turf puts the east side back at the start of the world
  return [west, south, east < west ? east + WORLD_SIZE : east, north]
}

watch(
  () => props.selectedDate,
  async () => {
    await nextTick()
    updateSnapshotViewportMetrics()
    const animate = animateNextSnapshotCentering.value
    animateNextSnapshotCentering.value = false
    centerSnapshotAroundSelectedTime(animate)
  },
)

watch(
  () => snapshotIntervalIndex.value,
  async () => {
    await nextTick()
    updateSnapshotViewportMetrics()
    centerSnapshotAroundSelectedTime()
  },
)

onMounted(() => {
  snapshotResizeObserver = new ResizeObserver(() => {
    updateSnapshotViewportMetrics()
  })
  if (snapshotViewport.value) {
    snapshotResizeObserver.observe(snapshotViewport.value)
    snapshotViewport.value.addEventListener(
      'gesturestart',
      onSnapshotGestureStart,
    )
    snapshotViewport.value.addEventListener(
      'gesturechange',
      onSnapshotGestureChange,
    )
  }
  updateSnapshotViewportMetrics()
  centerSnapshotAroundSelectedTime()
})

onUnmounted(() => {
  snapshotIsUnmounted = true
  snapshotActiveImageUrls = new Set()
  snapshotResizeObserver?.disconnect()
  snapshotResizeObserver = undefined
  snapshotViewport.value?.removeEventListener(
    'gesturestart',
    onSnapshotGestureStart,
  )
  snapshotViewport.value?.removeEventListener(
    'gesturechange',
    onSnapshotGestureChange,
  )
  revokeUnusedSnapshotImageUrls(new Set())
})
</script>

<style scoped>
.datetime-slider__snapshot-strip {
  position: relative;
  display: flex;
  align-items: center;
  height: 72px;
  padding: 6px 6px;
}

.datetime-slider__snapshot-times-wrapper {
  position: relative;
  flex: 1;
  min-width: 0;
  height: 100%;
}

.datetime-slider__snapshot-times {
  display: flex;
  align-items: center;
  gap: 0;
  height: 100%;
  overflow-x: auto;
  white-space: nowrap;
  scrollbar-width: none;
  -ms-overflow-style: none;
  cursor: grab;
  user-select: none;
}

.datetime-slider__snapshot-times.is-dragging {
  cursor: grabbing;
}

.datetime-slider__snapshot-times::-webkit-scrollbar {
  display: none;
}

.datetime-slider__snapshot-spacer {
  height: 1px;
  flex: 0 0 auto;
}

.datetime-slider__snapshot-center-line {
  position: absolute;
  left: 50%;
  top: 0;
  bottom: 0;
  width: 2px;
  transform: translateX(-50%);
  background-color: color-mix(in srgb, var(--ui-secondary) 90%, transparent);
  pointer-events: none;
  z-index: 2;
}

.datetime-slider__snapshot-frame {
  position: relative;
  width: 96px;
  min-width: 96px;
  height: 60px;
  border-radius: 6px;
  overflow: hidden;
  background-color: color-mix(in srgb, var(--ui-surface) 90%, transparent);
  border: 1px solid color-mix(in srgb, var(--ui-contrast) 18%, transparent);
}

.datetime-slider__snapshot-frame--empty {
  border-color: color-mix(in srgb, var(--ui-contrast) 30%, transparent);
}

.datetime-slider__snapshot-frame--selected {
  border-color: color-mix(in srgb, var(--ui-secondary) 90%, transparent);
}

.datetime-slider__snapshot-select-button {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  padding: 0;
  border: 0;
  color: inherit;
  background: transparent;
  text-align: left;
  cursor: pointer;
}

.datetime-slider__snapshot-select-button:focus-visible {
  z-index: 1;
  outline: 2px solid var(--ui-primary);
  outline-offset: -3px;
}

.datetime-slider__snapshot-image {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.datetime-slider__snapshot-image-mismatch-overlay {
  position: absolute;
  inset: 0;
  pointer-events: none;
  opacity: 0.4;
  background: repeating-linear-gradient(
    45deg,
    color-mix(in srgb, var(--ui-contrast) 30%, transparent),
    color-mix(in srgb, var(--ui-contrast) 30%, transparent) 8px,
    color-mix(in srgb, var(--ui-surface) 15%, transparent) 8px,
    color-mix(in srgb, var(--ui-surface) 15%, transparent) 16px
  );
}

.datetime-slider__snapshot-label {
  position: absolute;
  left: 4px;
  bottom: 4px;
  padding: 1px 5px;
  border-radius: 999px;
  font-size: 10px;
  color: color-mix(in srgb, var(--ui-contrast) 92%, transparent);
  background-color: color-mix(in srgb, var(--ui-surface) 75%, transparent);
}

.datetime-slider__snapshot-label--day-transition {
  display: flex;
  flex-direction: column;
  align-items: center;
  border-radius: 4px;
  gap: 1px;
}

.datetime-slider__snapshot-label-date {
  font-size: 9px;
  opacity: 0.75;
  line-height: 1.2;
}

.datetime-slider__snapshot-close {
  position: absolute;
  top: 50%;
  right: 6px;
  transform: translateY(-50%);
  z-index: 3;
}
</style>
