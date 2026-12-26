<template>
  <div class="datetime-slider" aria-labelledby="date time slider">
    <div
      ref="sliderContainer"
      class="slider-container"
      @keydown="isKeyboardActive = true"
      @pointerdown="isKeyboardActive = false"
    >
      <UiSlider
        class="datetime-slider__track tw:[--thumb:var(--ui-surface)] tw:dark:[--thumb:#fff]"
        :class="{
          'datetime-slider__track--keyboard': isKeyboardActive,
          'datetime-slider__track--touch': touchTick !== undefined,
        }"
        :aria-label="t('timeControl.selectedTime')"
        :model-value="dateIndex"
        :max="maxIndex"
        :format="formatIndex"
        @update:model-value="onSliderInput"
      >
        <template #track>
          <span
            class="datetime-slider__ticks"
            data-testid="slider-ticks"
            aria-hidden="true"
          >
            <span
              v-for="tick in tickValues"
              :key="tick"
              class="datetime-slider__tick"
              :class="{ 'datetime-slider__tick--filled': tick <= dateIndex }"
              :style="{ insetInlineStart: tickPosition(tick) }"
              data-testid="slider-tick"
            >
              <span
                class="datetime-slider__tick-label slider-chip"
                :class="{
                  'datetime-slider__tick-label--touch': tick === touchTick,
                }"
                data-testid="slider-tick-label"
                >{{ markLabels[tick] }}</span
              >
            </span>
          </span>
        </template>
        <template #thumb>
          <span
            class="datetime-slider__thumb-label slider-chip slider-chip--arrow-down"
            data-testid="slider-thumb-label"
            aria-hidden="true"
            >{{ dateString }}</span
          >
        </template>
      </UiSlider>
      <slot name="below-track"></slot>
    </div>
    <div class="datetime-slider__actions">
      <slot name="prepend"></slot>
      <div class="now-tracking-control">
        <UiTooltip :text="nowTrackingTooltip" type="description" side="top">
          <template #activator="{ props: tooltipProps }">
            <UiIconButton
              v-bind="tooltipProps"
              :icon="nowButtonIcon"
              :label="followNowLabel"
              :aria-pressed="doFollowNow ? 'true' : 'false'"
              :class="{ 'datetime-slider__button--active': doFollowNow }"
              @click="toggleFollowNow"
            />
          </template>
        </UiTooltip>
        <!-- A zone that does not fit is left out; then the date gives way,
             never the time -->
        <span ref="dateField" class="datetime-slider__datefield">
          <span class="datetime-slider__date-time">
            <span class="datetime-slider__date">{{ dateParts.date }}</span>
            <span>{{ dateParts.time }}</span>
            <span :class="{ 'datetime-slider__zone--hidden': !isZoneShown }">{{
              dateParts.zone
            }}</span>
          </span>
          <span ref="widest" class="datetime-slider__widest" aria-hidden="true">
            <span v-for="text in widestDates" :key="text" :data-text="text" />
          </span>
        </span>
        <!-- The time that was asked for is not one of this display -->
        <!-- A button: the whole text is in its tooltip, on hover, focus and
             a press -->
        <UiTooltip
          v-if="unavailableText"
          :text="unavailableText"
          side="top"
          toggleable
        >
          <template #activator="{ props: tooltipProps }">
            <output
              class="datetime-slider__unavailable"
              data-testid="slider-requested-unavailable"
            >
              <button
                v-bind="tooltipProps"
                type="button"
                class="datetime-slider__unavailable-button"
              >
                <UiIcon name="mdi-clock-alert-outline" size="sm" />
                <span class="datetime-slider__unavailable-text">{{
                  unavailableText
                }}</span>
              </button>
            </output>
          </template>
        </UiTooltip>
      </div>
      <slot name="after-date"></slot>
      <UiSpacer />
      <div class="play-controls">
        <UiMenu v-if="showSpeedControls">
          <UiTooltip :text="t('timeControl.playbackSpeed')" side="top">
            <template #activator="{ props: tooltipProps }">
              <MenuTrigger v-bind="tooltipProps">
                <template #render="{ props: triggerProps }">
                  <UiIconButton
                    v-bind="triggerProps"
                    icon="mdi-play-speed"
                    :label="t('timeControl.playbackSpeed')"
                  />
                </template>
              </MenuTrigger>
            </template>
          </UiTooltip>
          <UiMenuContent>
            <MenuRadioGroup
              :value="String(currentSpeed)"
              @value-change="setSpeed(Number($event))"
            >
              <MenuRadioItem
                v-for="speed in availableSpeeds"
                :key="speed"
                :value="String(speed)"
                close-on-select
                :class="menuItemClasses"
              >
                <span class="tw:flex-1">{{ formatSpeed(speed) }}</span>
                <MenuItemIndicator class="tw:text-(--ui-brand)">
                  <UiIcon name="mdi-check" size="sm" />
                </MenuItemIndicator>
              </MenuRadioItem>
            </MenuRadioGroup>
          </UiMenuContent>
        </UiMenu>
        <UiIconButton
          icon="mdi-skip-previous"
          :label="t('timeControl.previousStep')"
          @click="onStepBackward"
        />
        <UiIconButton
          :icon="playButtonIcon"
          :label="isPlaying ? t('timeControl.pause') : t('timeControl.play')"
          :class="{ 'datetime-slider__button--active': isPlaying }"
          @click="togglePlay"
        />
        <UiIconButton
          icon="mdi-skip-next"
          :label="t('timeControl.nextStep')"
          @click="onStepForward"
        />
      </div>
      <slot name="append"></slot>
    </div>
  </div>
</template>

<script setup lang="ts">
import {
  MenuItemIndicator,
  MenuRadioGroup,
  MenuRadioItem,
  MenuTrigger,
} from '@ui-sdk/vue/menu'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import UiSlider from '@/components/ui/field/UiSlider.vue'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import UiSpacer from '@/components/ui/layout/UiSpacer.vue'
import { UiMenu, UiMenuContent } from '@/components/ui/menu'
import { menuItemClasses } from '@/components/ui/menu/classes'
import UiTooltip from '@/components/ui/tooltip/UiTooltip.vue'
import {
  computed,
  onMounted,
  onUnmounted,
  ref,
  useTemplateRef,
  watch,
  type WatchHandle,
} from 'vue'
import { useElementSize } from '@vueuse/core'
import { useI18n } from 'vue-i18n'

import { toMultiScaleDateLabel } from '@/lib/date'
import {
  formatDisplayDate,
  formatDisplayDateParts,
} from '@/lib/date/formatDisplayDate'
import { getEquallySpacedSliderTicks } from '@/lib/date/sliderTicks'
import { findDateIndex, findNearestDateIndex } from '@/lib/utils/dates'
import { systemTimeAuthority } from '@/services/system-time'
import { countDateChangeByHand } from '@/services/useSelectedDate/dateChangesByHand'
import '@/assets/slider.css'

interface Properties {
  selectedDate?: Date
  dates: Date[]
  now?: Date
  isLoading?: boolean
  /** The time of the picture on the map, which comes after that of the slider */
  pictureDate?: Date
  playInterval?: number
  followNowInterval?: number
  autoPlay?: boolean
}

const props = withDefaults(defineProps<Properties>(), {
  isLoading: false,
  playInterval: 1000,
  followNowInterval: 60000,
  autoPlay: false,
})
const emit = defineEmits(['update:selectedDate'])

const { t } = useI18n()

const doFollowNow = defineModel<boolean>('doFollowNow', { default: true })
const showSnapshotFrames = defineModel<boolean>('showSnapshotFrames', {
  default: false,
})
/**
 * A time that was asked for from outside, such as the time in the URL. The
 * slider shows the date nearest to it, again each time the dates change, and
 * says so when that is another time. It is not the choice of the user: the
 * slider forgets it when the user chooses a time.
 */
const requestedDate = defineModel<Date | undefined>('requestedDate')
/** The user is choosing a time: the slider plays or is dragged */
const busy = defineModel<boolean>('busy', { default: false })

// Step size when playing an animation, and when clicking the previous and next frame buttons.
const playIncrement = 1
const stepIncrement = 1
const dateIndex = ref(0)

const defaultSpeed = 1
const currentSpeed = ref(defaultSpeed)
const availableSpeeds = [0.5, 1, 2, 4]

const playTimeoutTimer = ref<ReturnType<typeof setTimeout>>()

let followNowIntervalTimer: ReturnType<typeof setInterval> | null = null
const sliderContainer = ref<HTMLElement>()
const dragGestureStartY = ref(0)
const isTrackingDragGesture = ref(false)

const DRAG_UP_THRESHOLD_PX = 24
// How long the tick label under the finger stays after the finger is lifted
const TOUCH_TICK_LABEL_HIDE_DELAY_MS = 1000
// Roughly the width of a date label, so that labels shown together do not overlap
const MIN_MARK_LABEL_SPACING_PX = 100

const { width: sliderWidth } = useElementSize(sliderContainer)
// The date and the time come first: in a slider too narrow for all controls,
// with buttons for touch, only the playback speed gives way
const MIN_WIDTH_WITH_SPEED_PX = 400
const showSpeedControls = computed(
  () => sliderWidth.value >= MIN_WIDTH_WITH_SPEED_PX,
)

// Seconds only take room, unless the dates need them
const dateFormat = computed(() =>
  props.dates.some((date) => date.getTime() % 60_000 !== 0)
    ? 'dateTimeSecondsZone'
    : 'dateTimeZone',
)
// Show the thumb label while the slider is operated with the keyboard
const isKeyboardActive = ref(false)
// The tick nearest to the finger on a touch screen, its label is shown
const touchTick = ref<number>()
let touchTickHideTimer: ReturnType<typeof setTimeout> | undefined
let isTouchingSlider = false

const markLabels = computed<Record<number, string>>(() => {
  const ticks = getEquallySpacedSliderTicks(
    props.dates,
    sliderWidth.value,
    MIN_MARK_LABEL_SPACING_PX,
  )
  return Object.fromEntries(
    ticks.map(({ index, tick }) => [
      index,
      toMultiScaleDateLabel(props.dates[index], tick),
    ]),
  )
})

const tickValues = computed(() => Object.keys(markLabels.value).map(Number))

// Synchronise selectedDate property and local index variable.
watch(dateIndex, (index) => {
  emit('update:selectedDate', props.dates[index])
})

watch(
  () => props.selectedDate,
  (selectedDate) => {
    if (selectedDate === undefined) return
    let index = findDateIndex(props.dates, selectedDate)
    if (index === dateIndex.value) return
    dateIndex.value = index
  },
)

// When the input dates change, make sure the selected index is updated to point to the correct
// member of the new dates array.
watch(
  () => props.dates,
  (_dates, formerDates) => {
    // While it plays the slider goes on from the date it is at: the dates
    // are also renewed every minute, and the animation would start again
    const keepsPlaying =
      playTimeoutTimer.value !== undefined && (formerDates?.length ?? 0) > 0
    if (doFollowNow.value) {
      setDateToNow()
      emitSelectedDate()
    } else if (requestedDate.value && !keepsPlaying) {
      // From the time that was asked for, not from an earlier nearest date:
      // the result does not depend on the order in which the dates arrive
      showRequestedDate()
    } else if (props.selectedDate) {
      const oldDate = props.selectedDate
      dateIndex.value = findDateIndex(props.dates, oldDate)
    }
  },
  { immediate: true },
)

// Another time is asked for, such as by the back button of the browser
watch(requestedDate, () => {
  if (requestedDate.value && !doFollowNow.value) showRequestedDate()
})

function showRequestedDate(): void {
  if (!requestedDate.value) return
  const index = findNearestDateIndex(props.dates, requestedDate.value)
  if (index < 0) return
  dateIndex.value = index
  emitSelectedDate()
}

// For when the index stays and the date at it is another one
function emitSelectedDate(): void {
  const date = props.dates[dateIndex.value]
  if (props.selectedDate?.getTime() !== date?.getTime()) {
    emit('update:selectedDate', date)
  }
}

const unavailableText = computed(() => {
  const requested = requestedDate.value
  const shown = props.dates[dateIndex.value]
  if (!requested || !shown || doFollowNow.value) return undefined
  if (requested.getTime() === shown.getTime()) return undefined
  // A slider that plays by itself has left a time that it does have
  const isAvailable = props.dates.some(
    (date) => date.getTime() === requested.getTime(),
  )
  if (isAvailable) return undefined
  return t('timeControl.requestedUnavailable', {
    time: formatDisplayDate(requested, dateFormat.value),
  })
})

const maxIndex = computed(() => {
  if (props.dates === undefined) {
    return 0
  }
  return Math.max(props.dates.length - 1, 0)
})

// Now and play button styling is dependent on properties.
const nowButtonIcon = computed(() => {
  if (props.isLoading && !playTimeoutTimer.value) return 'mdi-loading mdi-spin'
  const hasSpecifiedNow = props.now !== undefined
  const iconName = 'mdi-clock'
  return hasSpecifiedNow ? iconName : `${iconName}-outline`
})
const isPlaying = computed(() => playTimeoutTimer.value !== undefined)
watch(
  () => isPlaying.value || isTrackingDragGesture.value,
  (isBusy) => (busy.value = isBusy),
)
const playButtonIcon = computed(() =>
  isPlaying.value ? 'mdi-pause' : 'mdi-play',
)
// The follow button is a toggle (aria-pressed), so its name stays the same
const followNowLabel = computed(() =>
  props.now
    ? t('timeControl.followSpecifiedTime')
    : t('timeControl.followCurrentTime'),
)

const dateString = computed(() => formatIndex(dateIndex.value))
const dateParts = computed(() => {
  const date =
    (isPlaying.value && props.pictureDate) || props.dates[dateIndex.value]
  return date
    ? formatDisplayDateParts(date, dateFormat.value)
    : { date: '', time: '', zone: '' }
})
// One date of every width. All digits are equally wide, so dates that only
// differ in their digits are too.
const widestDates = computed(() => {
  const dates = new Map<string, string>()
  for (const date of props.dates) {
    const text = formatDisplayDate(date, dateFormat.value)
    dates.set(text.replace(/\d/g, '0'), text)
  }
  return [...dates.values()]
})
// The zone is shown when it fits for the widest date, so that it does not come
// and go while stepping through the dates
const { width: dateFieldWidth } = useElementSize(useTemplateRef('dateField'))
const { width: widestWidth } = useElementSize(useTemplateRef('widest'))
const isZoneShown = computed(
  () => dateFieldWidth.value >= widestWidth.value - 0.5,
)

// Tooltip text for now-tracking control depending on if we use Date.now() or specified time
const nowTrackingTooltip = computed(() => {
  if (doFollowNow.value) {
    if (props.now) {
      return t('timeControl.trackingSpecifiedTime')
    }
    return t('timeControl.trackingCurrentTime')
  }

  if (props.now) {
    return t('timeControl.followSpecifiedTime')
  }
  return t('timeControl.followCurrentTime')
})

function onSliderInput(index: number | number[]): void {
  if (Array.isArray(index)) return
  requestedDate.value = undefined
  changeByHand(() => {
    dateIndex.value = index
  })
  stopFollowNow()
}

// Screen readers announce the date instead of its index
function formatIndex(index: number): string {
  const date = props.dates[index]
  return date ? formatDisplayDate(date, dateFormat.value) : ''
}

function tickPosition(index: number): string {
  return maxIndex.value > 0 ? `${(index / maxIndex.value) * 100}%` : '0%'
}

function toggleFollowNow(): void {
  requestedDate.value = undefined
  doFollowNow.value = !doFollowNow.value
}

function changeByHand(change: () => void): void {
  const previousIndex = dateIndex.value
  change()
  if (dateIndex.value !== previousIndex) countDateChangeByHand()
}

watch(
  doFollowNow,
  (newVal) => {
    if (newVal) {
      startFollowTimer()
    } else {
      stopFollowTimer()
    }
  },
  { immediate: true },
)

function startFollowTimer(): void {
  stopPlay()
  setDateToNow()
  followNowIntervalTimer = setInterval(setDateToNow, props.followNowInterval)
}

function stopFollowNow(): void {
  doFollowNow.value = false
}

function stopFollowTimer(): void {
  if (followNowIntervalTimer) clearInterval(followNowIntervalTimer)
  followNowIntervalTimer = null
}

function setDateToNow(): void {
  const now = props.now ?? systemTimeAuthority.now()
  dateIndex.value = findDateIndex(props.dates, now)
}

function isSliderGestureElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return Boolean(target.closest('[data-slot="slider-control"]'))
}

function onPointerDown(event: PointerEvent): void {
  if (!isSliderGestureElement(event.target)) return

  dragGestureStartY.value = event.clientY
  isTrackingDragGesture.value = true
}

function onPointerMove(event: PointerEvent): void {
  if (!isTrackingDragGesture.value) return

  const dragUpDistance = dragGestureStartY.value - event.clientY
  if (dragUpDistance >= DRAG_UP_THRESHOLD_PX) {
    showSnapshotFrames.value = true
  }
}

function stopDragGestureTracking(): void {
  isTrackingDragGesture.value = false
}

function onPointerUp(): void {
  stopDragGestureTracking()
}

// Touch screens cannot hover the ticks, so show the label of the tick nearest
// to the finger while it touches or drags the slider. Touch events, unlike
// pointer events, keep coming when the browser starts to scroll.
function showTouchTick(clientX: number): void {
  const track = sliderContainer.value?.querySelector(
    '[data-slot="slider-track"]',
  )
  if (!track || tickValues.value.length === 0) return
  const { left, width } = track.getBoundingClientRect()
  const fraction = maxIndex.value > 0 ? (clientX - left) / width : 0
  const index = fraction * maxIndex.value
  clearTimeout(touchTickHideTimer)
  touchTick.value = tickValues.value.reduce((nearest, tick) =>
    Math.abs(tick - index) < Math.abs(nearest - index) ? tick : nearest,
  )
}

function hideTouchTick(): void {
  clearTimeout(touchTickHideTimer)
  touchTickHideTimer = undefined
  touchTick.value = undefined
}

function onTouchStart(event: TouchEvent): void {
  if (event.touches.length !== 1 || !isSliderGestureElement(event.target)) {
    return
  }
  isTouchingSlider = true
  showTouchTick(event.touches[0].clientX)
}

function onTouchMove(event: TouchEvent): void {
  if (!isTouchingSlider) return
  if (event.touches.length !== 1) {
    onTouchEnd()
    return
  }
  showTouchTick(event.touches[0].clientX)
}

function onTouchEnd(): void {
  if (!isTouchingSlider) return
  isTouchingSlider = false
  clearTimeout(touchTickHideTimer)
  touchTickHideTimer = setTimeout(hideTouchTick, TOUCH_TICK_LABEL_HIDE_DELAY_MS)
}

function togglePlay(): void {
  // To play or to stop is a choice of the user; to play by itself is not
  requestedDate.value = undefined
  if (playTimeoutTimer.value) {
    stopPlay()
  } else {
    startPlay()
  }
}

function startPlay(): void {
  stopFollowNow()
  play()
}

// Watch handle allows for unwatching a watch
// https://vuejs.org/guide/essentials/watchers.html#stopping-a-watcher
const playLoadingWatchHandle = ref<WatchHandle>()

// Stops watching the loading state and cleans up the watch handle
function unwatchPlayLoading(): void {
  playLoadingWatchHandle.value?.()
  playLoadingWatchHandle.value = undefined
}

function stopPlay(): void {
  if (playTimeoutTimer.value) {
    unwatchPlayLoading()
    clearTimeout(playTimeoutTimer.value)
    playTimeoutTimer.value = undefined
  }
}

function play(): void {
  if (props.isLoading) {
    // Watch the loading state and wait until it finishes before continuing
    playLoadingWatchHandle.value = watch(
      () => props.isLoading,
      (newVal) => {
        if (!newVal) {
          unwatchPlayLoading()
          // Proceed with the play process once loading is complete
          continuePlay()
        }
      },
    )
  } else {
    // Directly proceed if not loading
    continuePlay()
  }
}

function continuePlay(): void {
  if (dateIndex.value === maxIndex.value) {
    dateIndex.value = 0
  } else {
    increment(playIncrement)
  }
  playTimeoutTimer.value = setTimeout(
    play,
    props.playInterval * (1 / currentSpeed.value),
  )
}

// A step stops playing, also with the keyboard and on touch screens
function onStepBackward(): void {
  stepBackward()
  stopPlay()
}

function onStepForward(): void {
  stepForward()
  stopPlay()
}

function stepBackward(): void {
  requestedDate.value = undefined
  stopFollowNow()
  changeByHand(() => decrement(stepIncrement))
}

function stepForward(): void {
  requestedDate.value = undefined
  stopFollowNow()
  changeByHand(() => increment(stepIncrement))
}

function decrement(step: number): void {
  dateIndex.value = Math.max(dateIndex.value - step, 0)
}

function increment(step: number): void {
  dateIndex.value = Math.min(dateIndex.value + step, maxIndex.value)
}

function setSpeed(speed: number) {
  currentSpeed.value = speed
}

function formatSpeed(speed: number) {
  return speed === defaultSpeed ? 'Normal' : `${speed}x`
}

watch(
  () => props.autoPlay,
  () => {
    if (props.autoPlay) startPlay()
  },
  { immediate: true },
)

onMounted(() => {
  sliderContainer.value?.addEventListener('pointerdown', onPointerDown)
  window.addEventListener('pointermove', onPointerMove)
  window.addEventListener('pointerup', onPointerUp)
  window.addEventListener('pointercancel', onPointerUp)
  sliderContainer.value?.addEventListener('touchstart', onTouchStart, {
    passive: true,
  })
  window.addEventListener('touchmove', onTouchMove, { passive: true })
  window.addEventListener('touchend', onTouchEnd)
  window.addEventListener('touchcancel', onTouchEnd)
})

onUnmounted(() => {
  sliderContainer.value?.removeEventListener('pointerdown', onPointerDown)
  window.removeEventListener('pointermove', onPointerMove)
  window.removeEventListener('pointerup', onPointerUp)
  window.removeEventListener('pointercancel', onPointerUp)
  sliderContainer.value?.removeEventListener('touchstart', onTouchStart)
  window.removeEventListener('touchmove', onTouchMove)
  window.removeEventListener('touchend', onTouchEnd)
  window.removeEventListener('touchcancel', onTouchEnd)
  hideTouchTick()
  stopDragGestureTracking()
  showSnapshotFrames.value = false
  stopFollowTimer()
})
</script>

<style scoped>
/* A parent can round the bottom corners with --datetime-slider-corner-radius,
   e.g. to follow the rounded corners of the window. The top corners are
   rounded up to 15px. The content is inset to stay clear of the corners.
   A square slider placed in the rounded corners of a screen can inset its
   content with --datetime-slider-safe-corner-radius instead. */
.datetime-slider {
  --_corner-radius: var(--datetime-slider-corner-radius, 0px);
  --_safe-corner-radius: var(
    --datetime-slider-safe-corner-radius,
    var(--_corner-radius)
  );
  --_top-corner-radius: min(var(--_corner-radius), 15px);
  --datetime-slider-inline-padding: max(
    10px,
    calc(var(--_safe-corner-radius) * 0.35),
    calc(var(--_top-corner-radius) - 1px)
  );
  --datetime-slider-bottom-padding: max(
    6px,
    calc(var(--_safe-corner-radius) * 0.35),
    env(safe-area-inset-bottom, 0px)
  );
  border-radius: var(--_top-corner-radius) var(--_top-corner-radius)
    var(--_corner-radius) var(--_corner-radius);
}

.slider-container {
  position: relative;
  padding: 0px var(--datetime-slider-inline-padding);
}

/* The buttons are --ui-control-height high: 32px compact, 40px comfortable,
   44px touch, with 4px below them (more in rounded corners). A parent that
   keeps clear of the slider (SpatialDisplayComponent) counts on this. */
.datetime-slider__actions {
  display: flex;
  flex-direction: row;
  align-items: flex-start;
  height: calc(
    var(--ui-control-height) + var(--datetime-slider-bottom-padding) - 2px
  );
  padding: 0px var(--datetime-slider-inline-padding)
    var(--datetime-slider-bottom-padding);
}

.datetime-slider__datefield {
  display: grid;
  grid-template-columns: minmax(0, max-content);
  margin: auto;
  font-variant-numeric: tabular-nums;
  flex: 0 1 auto;
  /* Never push the buttons out of a narrow slider */
  min-width: 0;
  overflow: hidden;
  white-space: pre;
}

.datetime-slider__unavailable {
  display: flex;
  flex: 0 1000 auto;
  min-width: var(--ui-icon-size-sm, 1rem);
  margin-inline-start: 0.5rem;
  color: var(--ui-muted);
  white-space: nowrap;
}

.datetime-slider__unavailable-button {
  display: flex;
  flex: 1 1 auto;
  align-items: center;
  gap: var(--ui-control-gap);
  min-width: 0;
  padding: 0;
  overflow: hidden;
  font: inherit;
  color: inherit;
  cursor: default;
  background: none;
  border: 0;
  border-radius: var(--ui-radius-control);
}

.datetime-slider__unavailable-button:focus-visible {
  outline: 2px solid var(--ui-ring);
  outline-offset: -2px;
}

.datetime-slider__unavailable-button > :first-child {
  flex: none;
}

.datetime-slider__unavailable-text {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}

.datetime-slider__datefield > * {
  grid-area: 1 / 1;
}

.datetime-slider__date-time {
  display: flex;
  min-width: 0;
}

.datetime-slider__date {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}

.datetime-slider__zone--hidden {
  width: 0;
  overflow: hidden;
  visibility: hidden;
}

/* Keeps the room of the widest date, which is not part of the content */
.datetime-slider__widest {
  display: grid;
  width: max-content;
  visibility: hidden;
}

.datetime-slider__widest > * {
  grid-area: 1 / 1;
}

.datetime-slider__widest > *::before {
  content: attr(data-text);
}

/* 44px touch buttons are their own touch target (--ui-target-size), so they
   need less room between them; that keeps them in a phone-wide slider */
.now-tracking-control {
  display: flex;
  flex-direction: row;
  /* The date gives way, not the buttons */
  min-width: 0;
  gap: max(8px, 15px - var(--ui-target-size));
}

.play-controls {
  display: flex;
  flex-direction: row;
  gap: max(0px, 10px - var(--ui-target-size));
}

/* Following now or playing */
.datetime-slider__button--active {
  color: var(--ui-primary);
}

/* The track spans the full width, so it lines up with the below-track slot */
.datetime-slider__track {
  --fill: var(--ui-primary);
  --rail: color-mix(in srgb, var(--ui-contrast) 16%, var(--ui-surface));
  --rail-hover: color-mix(in srgb, var(--ui-contrast) 24%, var(--ui-surface));
  --mark: color-mix(in srgb, var(--ui-contrast) 30%, var(--ui-surface));
}

.datetime-slider__track :deep([data-slot='slider-control']) {
  height: 18px;
}

.datetime-slider__track :deep([data-slot='slider-track']) {
  background-color: var(--rail);
  transition: background-color 0.3s;
}

.datetime-slider__track:hover :deep([data-slot='slider-track']) {
  background-color: var(--rail-hover);
}

.datetime-slider__track :deep([data-slot='slider-indicator']) {
  height: 6px;
  margin-top: -1px;
  background-color: var(--fill);
}

.datetime-slider__track :deep([data-slot='slider-thumb']) {
  width: 14px;
  height: 14px;
  border-color: var(--fill);
  background-color: var(--thumb);
  transition: box-shadow 0.3s;
}

.datetime-slider__track :deep([data-slot='slider-thumb']:focus-within) {
  box-shadow: 0 0 0 5px color-mix(in srgb, var(--fill) 20%, transparent);
}

.datetime-slider__tick {
  position: absolute;
  top: 0;
  width: 4px;
  height: 4px;
  margin-inline-start: -2px;
  border-radius: 50%;
  background-color: var(--ui-surface);
  box-shadow: 0 0 0 2px var(--mark);
}

.datetime-slider__tick--filled {
  box-shadow: 0 0 0 2px var(--fill);
}

/* Larger hover area around the small tick dots */
.datetime-slider__tick::after {
  content: '';
  position: absolute;
  inset: -6px;
}

.datetime-slider__thumb-label,
.datetime-slider__tick-label {
  position: absolute;
  left: 50%;
  transform: translateX(-50%);
  opacity: 0;
  visibility: hidden;
}

/* Above the thumb, with the arrow tip touching it. Shown on hover, while
   dragging and on keyboard use; not on :focus-within alone, a mouse press
   focuses the thumb too. Hover only counts with a pointer that can hover: a
   tap leaves the thumb hovered on a touch screen. */
.datetime-slider__thumb-label {
  bottom: calc(100% + 8px);
  transition:
    opacity 0.2s,
    visibility 0.2s;
}

/* Same height above the track as the thumb label */
.datetime-slider__tick-label {
  bottom: calc(100% + 11px);
  pointer-events: none;
  transition: opacity 0.3s;
}

:deep([data-slot='slider-thumb'][data-dragging]) .datetime-slider__thumb-label,
.datetime-slider__track--keyboard
  :deep([data-slot='slider-thumb']:focus-within)
  .datetime-slider__thumb-label {
  opacity: 1;
  visibility: visible;
}

@media (hover: hover) {
  :deep([data-slot='slider-thumb']:hover) .datetime-slider__thumb-label,
  /* Hovering any dot shows the labels of all dots */
  .datetime-slider__track:not(.datetime-slider__track--touch)
    .datetime-slider__ticks:has(.datetime-slider__tick:hover)
    .datetime-slider__tick-label {
    opacity: 1;
    visibility: visible;
  }
}

/* On a touch screen only the label of the tick nearest to the finger, above
   the thumb label (32px chip plus a 4px gap) so the two do not overlap */
.datetime-slider__tick-label--touch {
  bottom: calc(100% + 11px + 32px + 4px);
  opacity: 1;
  visibility: visible;
}
</style>
