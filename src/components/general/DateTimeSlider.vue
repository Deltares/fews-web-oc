<template>
  <div
    ref="root"
    class="datetime-slider"
    :class="{ 'datetime-slider--narrow': isNarrow }"
  >
    <div
      ref="sliderContainer"
      class="slider-container"
      @keydown="isKeyboardActive = true"
      @pointerdown="isKeyboardActive = false"
    >
      <SliderRail
        v-if="dates.length > 1"
        :dates="dates"
        :now="currentTime"
        :runStart="runStart"
        :output="output"
        :loop="shownLoop"
        :canToggleLoop="!showSpeedControls && !!loopRange"
        :isWholeRepeated="loopChoice === 'whole'"
        @toggleLoop="toggleLoop"
      />
      <UiSlider
        class="datetime-slider__track tw:[--thumb:var(--ui-surface)] tw:dark:[--thumb:#fff]"
        :class="{
          'datetime-slider__track--keyboard': isKeyboardActive,
          'datetime-slider__track--mouse': !isTouch,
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
            class="datetime-slider__thumb-label slider-chip"
            data-testid="slider-thumb-label"
            aria-hidden="true"
            :style="{ transform: `translateX(-${tickPosition(dateIndex)})` }"
            >{{ dateString }}</span
          >
        </template>
      </UiSlider>
      <slot name="below-track"></slot>
    </div>
    <div class="datetime-slider__actions">
      <slot name="prepend"></slot>
      <div class="now-tracking-control">
        <UiTooltip
          :text="withKey(nowTrackingTooltip, timeKeys.followNow.value)"
          type="description"
          side="top"
        >
          <template #activator="{ props: tooltipProps }">
            <UiIconButton
              v-bind="tooltipProps"
              :icon="nowButtonIcon"
              :label="followNowLabel"
              :tooltip="false"
              :aria-keyshortcuts="timeKeys.followNow.value?.ariaKeyshortcuts"
              :aria-pressed="isFollowing ? 'true' : 'false'"
              :class="{ 'datetime-slider__button--active': isFollowing }"
              @click="toggleFollowNow"
            >
              <ShortcutBadge
                v-if="timeKeys.followNow.value"
                shortcut="time.followNow"
              />
            </UiIconButton>
          </template>
        </UiTooltip>
        <!-- A zone that does not fit is left out; then the date gives way,
             never the time -->
        <span
          v-if="isCompared"
          class="datetime-slider__side"
          :class="{ 'datetime-slider__side--off': isOtherShown }"
          data-testid="slider-side"
          >A</span
        >
        <span
          ref="dateField"
          class="datetime-slider__datefield"
          :class="{ 'datetime-slider__datefield--off': isOtherShown }"
        >
          <span class="datetime-slider__date-time">
            <span class="datetime-slider__date">{{
              isYearShown ? dateParts.date : dateParts.shortDate
            }}</span>
            <span>{{ dateParts.time }}</span>
            <span :class="{ 'datetime-slider__zone--hidden': !isZoneShown }">{{
              dateParts.zone
            }}</span>
          </span>
          <span
            ref="widestShort"
            class="datetime-slider__widest"
            aria-hidden="true"
          >
            <span
              v-for="text in widestShortDates"
              :key="text"
              :data-text="text"
            />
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
      <SliderDataInfo
        :texts="dataInfo"
        :offset="stepOffset"
        :announce="announceDataInfo"
        :quiet="busy"
        @omitted="emit('dataInfoOmitted', $event)"
      />
      <div class="play-controls">
        <UiMenu v-if="showSpeedControls">
          <UiTooltip :text="playMenuLabel" side="top">
            <template #activator="{ props: tooltipProps }">
              <MenuTrigger v-bind="tooltipProps">
                <template #render="{ props: triggerProps }">
                  <UiIconButton
                    v-bind="triggerProps"
                    icon="mdi-play-speed"
                    :label="playMenuLabel"
                  />
                </template>
              </MenuTrigger>
            </template>
          </UiTooltip>
          <UiMenuContent>
            <MenuRadioGroup
              v-if="loopRange"
              v-model:value="loopChoice"
              :aria-label="t('timeControl.repeat')"
            >
              <MenuRadioItem
                v-for="choice in loopChoices"
                :key="choice.value"
                :value="choice.value"
                close-on-select
                :class="menuItemClasses"
              >
                <span class="tw:flex-1">{{ choice.label }}</span>
                <MenuItemIndicator class="tw:text-(--ui-brand)">
                  <UiIcon name="mdi-check" size="sm" />
                </MenuItemIndicator>
              </MenuRadioItem>
            </MenuRadioGroup>
            <UiDivider v-if="loopRange" />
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
          :title="
            withKey(t('timeControl.previousStep'), timeKeys.previous.value)
          "
          :aria-keyshortcuts="timeKeys.previous.value?.ariaKeyshortcuts"
          @click="onStepBackward"
        >
          <ShortcutBadge
            v-if="timeKeys.previous.value"
            shortcut="time.previous"
          />
        </UiIconButton>
        <UiIconButton
          :icon="playButtonIcon"
          :label="playLabel"
          :title="withKey(playLabel, timeKeys.playPause.value)"
          :aria-keyshortcuts="timeKeys.playPause.value?.ariaKeyshortcuts"
          :class="{ 'datetime-slider__button--active': isPlaying }"
          @click="togglePlay"
        >
          <ShortcutBadge
            v-if="timeKeys.playPause.value"
            shortcut="time.playPause"
          />
        </UiIconButton>
        <UiIconButton
          icon="mdi-skip-next"
          :label="t('timeControl.nextStep')"
          :title="withKey(t('timeControl.nextStep'), timeKeys.next.value)"
          :aria-keyshortcuts="timeKeys.next.value?.ariaKeyshortcuts"
          @click="onStepForward"
        >
          <ShortcutBadge v-if="timeKeys.next.value" shortcut="time.next" />
        </UiIconButton>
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
import UiDivider from '@/components/ui/divider/UiDivider.vue'
import { UiMenu, UiMenuContent } from '@/components/ui/menu'
import { menuItemClasses } from '@/components/ui/menu/classes'
import UiTooltip from '@/components/ui/tooltip/UiTooltip.vue'
import {
  computed,
  onBeforeUnmount,
  onMounted,
  onUnmounted,
  ref,
  useTemplateRef,
  watch,
  type WatchHandle,
} from 'vue'
import { useElementSize, useStorage } from '@vueuse/core'
import { useI18n } from 'vue-i18n'

import { toMultiScaleDateLabel } from '@/lib/date'
import {
  formatDisplayDate,
  formatDisplayDateParts,
} from '@/lib/date/formatDisplayDate'
import { getEquallySpacedSliderTicks } from '@/lib/date/sliderTicks'
import { toDisplayDateTime } from '@/lib/date/timeZone'
import { findNearestDateIndex, getStepAround } from '@/lib/utils/dates'
import {
  formatStepOffset,
  getStepOffsetWidths,
  type StepOffset,
} from '@/lib/time/stepOffset'
import { getLoopRange, type LoopRange } from '@/lib/time/rail'
import { formatDuration } from '@/lib/time/duration'
import { useCurrentTime } from '@/services/useCurrentTime'
import { useDensity } from '@/services/useDensity'
import type { DataText } from '@/lib/runs/noticeText'
import type { OutputTimes } from '@/lib/runs/shownRun'
import SliderRail from './SliderRail.vue'
import SliderDataInfo from './SliderDataInfo.vue'
import ShortcutBadge from '@/components/shortcuts/ShortcutBadge.vue'
import {
  useTimeSliderShortcuts,
  type TimeKeyHint,
} from '@/services/useShortcut/timeSlider'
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
  /** Play by itself from the start, over the recent part */
  autoPlay?: boolean
  /** Which map the dates are of; autoplay starts again on another one */
  mapKey?: string
  /** The start of the forecast run of the data, T0 */
  runStart?: Date
  /** What the data is, from long to short */
  dataInfo?: (string | DataText)[]
  /** Say the warning of the data when it appears */
  announceDataInfo?: boolean
  /** The first and last time that the run of the data has made */
  output?: OutputTimes
  /** The map is compared with a kept picture B: this is the time of A */
  isCompared?: boolean
  /** The map shows B now */
  isOtherShown?: boolean
}

const props = withDefaults(defineProps<Properties>(), {
  isLoading: false,
  playInterval: 1000,
  autoPlay: false,
  dataInfo: () => [],
})
const emit = defineEmits<{
  'update:selectedDate': [date: Date]
  /** The slider has no room for what the data is, not even its short form */
  dataInfoOmitted: [isOmitted: boolean]
  /** The slider goes while it plays: it did not come to a stop */
  playAbandoned: []
}>()

const { t } = useI18n()
const { isTouch } = useDensity()

const doFollowNow = defineModel<boolean>('doFollowNow', { default: true })
const showSnapshotFrames = defineModel<boolean>('showSnapshotFrames', {
  default: false,
})
/**
 * The time to show whatever the dates are: the time in the URL, or the one
 * that was chosen before in another display. The slider shows the date nearest
 * to it, again each time the dates change, and says so when that is another
 * time. It is forgotten when the user chooses a time in this slider.
 */
const requestedDate = defineModel<Date | undefined>('requestedDate')
/** The slider plays or is dragged: what it shows is not yet chosen */
const busy = defineModel<boolean>('busy', { default: false })
/**
 * The time that is shown stays, but the user did not choose it: it does not go
 * along to other displays. Cleared when the user chooses a time.
 */
const isHeld = defineModel<boolean>('held', { default: false })

// Step size when playing an animation, and when clicking the previous and next frame buttons.
const playIncrement = 1
const stepIncrement = 1
const dateIndex = ref(0)
/** The now that the step was chosen for, when following */
const followedTime = ref<number>()

const defaultSpeed = 1
const currentSpeed = ref(defaultSpeed)
const availableSpeeds = [0.5, 1, 2, 4]

const playTimeoutTimer = ref<ReturnType<typeof setTimeout>>()
// Watch handle allows for unwatching a watch
// https://vuejs.org/guide/essentials/watchers.html#stopping-a-watcher
const playLoadingWatchHandle = ref<WatchHandle>()

const sliderContainer = ref<HTMLElement>()
const dragGestureStartY = ref(0)
const isTrackingDragGesture = ref(false)

const MINUTE_MS = 60_000
const DRAG_UP_THRESHOLD_PX = 24
// How long the tick label under the finger stays after the finger is lifted
const TOUCH_TICK_LABEL_HIDE_DELAY_MS = 1000
// Roughly the width of a date label, so that labels shown together do not overlap
const MIN_MARK_LABEL_SPACING_PX = 100

const { width: sliderWidth } = useElementSize(sliderContainer)
// The date and the time come first: in a slider too narrow for all controls,
// with buttons for touch, only the playback speed gives way
const MIN_WIDTH_WITH_SPEED_PX = 400
const MAX_NARROW_PX = 340
// On a narrow slider the label of the loop on the rail is the choice instead
const showSpeedControls = computed(
  () => sliderWidth.value >= MIN_WIDTH_WITH_SPEED_PX,
)
// On the narrowest phones a smaller date keeps its time zone
const isNarrow = computed(
  () => sliderWidth.value > 0 && sliderWidth.value < MAX_NARROW_PX,
)
const playMenuLabel = computed(() =>
  loopRange.value
    ? t('timeControl.playbackOptions')
    : t('timeControl.playbackSpeed'),
)

const currentTime = useCurrentTime()

// Following keeps up with the time, which is renewed twice a minute
watch(currentTime, () => {
  if (doFollowNow.value) setDateToNow()
})

// What plays by itself: the recent part, unless the user chose all of it
const loopChoice = useStorage<string>(
  'weboc-map-loop-v1.0.0',
  'recent',
  sessionStorage,
  { writeDefaults: false },
)
const loopRange = computed(() =>
  props.autoPlay
    ? getLoopRange(props.dates, props.now ?? currentTime.value)
    : undefined,
)
/** What repeats, as marked on the rail */
const shownLoop = computed(() => {
  if (loopChoice.value === 'recent') return loopRange.value
  // The whole period is only marked where the mark is also the way back
  if (showSpeedControls.value || !loopRange.value) return undefined
  return { start: 0, end: maxIndex.value }
})
function toggleLoop(): void {
  loopChoice.value = loopChoice.value === 'recent' ? 'whole' : 'recent'
}
const loopChoices = computed(() => {
  const range = loopRange.value
  if (!range) return []
  const length = formatDuration(
    props.dates[range.end].getTime() - props.dates[range.start].getTime(),
  )
  return [
    { value: 'recent', label: t('timeControl.repeatRecent', { length }) },
    { value: 'whole', label: t('timeControl.repeatWhole') },
  ]
})

// How long it rests at the last step, in steps
const REST_STEPS = 3
/** It plays by itself: it still follows now, the user chose no time */
const isAutoPlaying = ref(false)
/** Playing goes round in the recent part */
const isLooping = ref(false)
const isFollowing = computed(() => doFollowNow.value && !isAutoPlaying.value)

function isInLoop(index: number): boolean {
  const range = loopRange.value
  return !!range && index >= range.start && index <= range.end
}

/**
 * How far the step that is shown is from now, while the slider follows now. A
 * time that FEWS specifies is not now.
 */
const stepOffset = computed<StepOffset | undefined>(() => {
  const shown = props.dates[dateIndex.value]
  const followed = followedTime.value
  if (!isFollowing.value || props.now || !shown) return undefined
  if (followed === undefined) return undefined
  // Whole minutes, as the clock in the header shows them
  const now = Math.floor(followed / MINUTE_MS) * MINUTE_MS
  const step = getStepAround(props.dates, now, (date) => date.getTime())
  const text = formatStepOffset(shown.getTime() - now, step)
  return {
    // Of A only: nothing is told while the map shows picture B
    text: props.isOtherShown ? undefined : text,
    hint: t('timeControl.nearestStepToNow', {
      time: formatDisplayDate(now, 'timeZone'),
    }),
    widths: [...getStepOffsetWidths(step), ...(text ? [text] : [])],
  }
})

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
    let index = nearestIndex(selectedDate)
    if (index === dateIndex.value) return
    // A time that was chosen elsewhere, such as a snapshot, ends playing
    stopPlay()
    dateIndex.value = index
  },
)

/** The step to show for a time; the first one without dates */
function nearestIndex(date: Date): number {
  return Math.max(findNearestDateIndex(props.dates, date), 0)
}

// The dates of another map arrive later than its key, or together with it
let isOtherMap = false

// When the input dates change, make sure the selected index is updated to point to the correct
// member of the new dates array.
watch(
  [() => props.dates, () => props.mapKey],
  ([dates, mapKey], [formerDates, formerMapKey]) => {
    if (formerDates && mapKey !== formerMapKey) isOtherMap = true
    if (dates === formerDates) return
    // A map opens at now, also while the one before it was playing
    if (isOtherMap && isAutoPlaying.value) stopPlay()
    const restartsAutoPlay = isOtherMap && props.autoPlay
    isOtherMap = false
    // While it plays the slider goes on from the date it is at: the dates
    // are also renewed every minute, and the animation would start again
    const keepsPlaying =
      playTimeoutTimer.value !== undefined && (formerDates?.length ?? 0) > 0
    if (doFollowNow.value && !(isAutoPlaying.value && keepsPlaying)) {
      setDateToNow()
      emitSelectedDate()
    } else if (requestedDate.value && !keepsPlaying) {
      // From the time that was asked for, not from an earlier nearest date:
      // the result does not depend on the order in which the dates arrive
      showRequestedDate()
    } else if (props.selectedDate) {
      dateIndex.value = nearestIndex(props.selectedDate)
    }
    if (restartsAutoPlay && props.dates.length > 1) startAutoPlay()
  },
  { immediate: true },
)

// Another time is asked for, such as by the back button of the browser
watch(requestedDate, () => {
  if (!requestedDate.value || doFollowNow.value) return
  stopPlay()
  showRequestedDate()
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
// Also while it waits for the picture to load before it starts
const isPlaying = computed(
  () =>
    playTimeoutTimer.value !== undefined ||
    playLoadingWatchHandle.value !== undefined,
)
// At once: the display must not take the first step for a chosen time
watch(
  () => isPlaying.value || isTrackingDragGesture.value,
  (isBusy) => (busy.value = isBusy),
  { flush: 'sync' },
)
const playButtonIcon = computed(() =>
  isPlaying.value ? 'mdi-pause' : 'mdi-play',
)
const playLabel = computed(() =>
  isPlaying.value ? t('timeControl.pause') : t('timeControl.play'),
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
    : { date: '', shortDate: '', time: '', zone: '' }
})
// One date of every width. All digits are equally wide, so dates that only
// differ in their digits are too.
const widestDates = computed(() => {
  return onePerWidth(
    props.dates.map((date) => formatDisplayDate(date, dateFormat.value)),
  )
})
const widestShortDates = computed(() =>
  onePerWidth(
    props.dates.map((date) => {
      const parts = formatDisplayDateParts(date, dateFormat.value)
      return `${parts.shortDate}${parts.time}${parts.zone}`
    }),
  ),
)

function onePerWidth(texts: string[]): string[] {
  const dates = new Map<string, string>()
  for (const text of texts) dates.set(text.replace(/\d/g, '0'), text)
  return [...dates.values()]
}

// The date gives up its year first, when that is the current year, and then
// its zone. Judged by the widest date, so that they do not come and go while
// stepping through the dates.
const { width: dateFieldWidth } = useElementSize(useTemplateRef('dateField'))
const { width: widestWidth } = useElementSize(useTemplateRef('widest'))
const { width: widestShortWidth } = useElementSize(
  useTemplateRef('widestShort'),
)
const fitsDates = (width: number) => dateFieldWidth.value >= width - 0.5
const canLeaveYear = computed(() => {
  const yearOf = (date: Date) => toDisplayDateTime(date).year
  const year = yearOf(currentTime.value)
  return props.dates.every((date) => yearOf(date) === year)
})
const isYearShown = computed(
  () => !canLeaveYear.value || fitsDates(widestWidth.value),
)
const isZoneShown = computed(() =>
  fitsDates(isYearShown.value ? widestWidth.value : widestShortWidth.value),
)

// Tooltip text for now-tracking control depending on if we use Date.now() or specified time
const nowTrackingTooltip = computed(() => {
  if (isFollowing.value) {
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
  isAutoPlaying.value = false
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
  // The map is not at now while it plays by itself
  if (isAutoPlaying.value) {
    stopPlay()
    doFollowNow.value = true
    setDateToNow()
    return
  }
  if (!doFollowNow.value) {
    doFollowNow.value = true
    return
  }
  // Stays at the last step there has been, not at one that is yet to come
  isHeld.value = true
  doFollowNow.value = false
  changeByHand(() => {
    const now = (props.now ?? systemTimeAuthority.now()).getTime()
    const last = props.dates.findLastIndex((date) => date.getTime() <= now)
    dateIndex.value = Math.max(last, 0)
  })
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
      stopPlay()
      setDateToNow()
    } else if (isAutoPlaying.value) {
      // A time was chosen elsewhere, such as in the address or a snapshot
      stopPlay()
    }
  },
  { immediate: true },
)

/** For what the user does to choose a time */
function stopFollowNow(): void {
  doFollowNow.value = false
  isHeld.value = false
}

function setDateToNow(): void {
  if (isAutoPlaying.value) return
  const now = props.now ?? systemTimeAuthority.now()
  followedTime.value = now.getTime()
  dateIndex.value = nearestIndex(now)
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
  if (isPlaying.value) {
    // To stop is to choose the time on the map
    stopFollowNow()
    stopPlay()
  } else {
    startPlay()
  }
}

function startPlay(): void {
  stopFollowNow()
  // In the middle of the period it plays on as ever
  isLooping.value = isInLoop(dateIndex.value)
  play()
}

// The map opens at now and shows that first
function startAutoPlay(): void {
  // A time that is chosen or asked for stays on the map
  if (!doFollowNow.value || requestedDate.value) return
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
  stopPlay()
  isAutoPlaying.value = true
  isLooping.value = true
  schedulePlay()
}

// Stops watching the loading state and cleans up the watch handle
function unwatchPlayLoading(): void {
  playLoadingWatchHandle.value?.()
  playLoadingWatchHandle.value = undefined
}

function stopPlay(): void {
  isAutoPlaying.value = false
  unwatchPlayLoading()
  clearTimeout(playTimeoutTimer.value)
  playTimeoutTimer.value = undefined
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

/** The steps that play now */
function playedRange(): LoopRange {
  const range =
    isLooping.value && loopChoice.value === 'recent'
      ? loopRange.value
      : undefined
  return range ?? { start: 0, end: maxIndex.value }
}

function continuePlay(): void {
  const { start, end } = playedRange()
  if (dateIndex.value >= end || dateIndex.value < start) {
    dateIndex.value = start
  } else {
    increment(playIncrement)
  }
  schedulePlay()
}

function schedulePlay(): void {
  const isResting = isLooping.value && dateIndex.value >= playedRange().end
  playTimeoutTimer.value = setTimeout(
    play,
    (props.playInterval * (isResting ? REST_STEPS : 1)) / currentSpeed.value,
  )
}

// A step stops playing, also with the keyboard and on touch screens. Without a
// step to go to and without playing nothing changes: it goes on following now
function onStepBackward(): void {
  if (!isPlaying.value && dateIndex.value <= 0) return
  stepBackward()
  stopPlay()
}

function onStepForward(): void {
  if (!isPlaying.value && dateIndex.value >= maxIndex.value) return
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
  return speed === defaultSpeed ? t('timeControl.normalSpeed') : `${speed}x`
}

const timeKeys = useTimeSliderShortcuts(useTemplateRef('root'), {
  previous: onStepBackward,
  next: onStepForward,
  playPause: togglePlay,
  followNow: toggleFollowNow,
  isLoading: () => props.isLoading,
})

/** The text of a button with its key, like "Next step (L)" */
function withKey(text: string, key: TimeKeyHint | undefined): string {
  return key ? `${text} (${key.text})` : text
}

// Once there are dates to play
watch(
  () => props.autoPlay && props.dates.length > 1,
  (canPlay) => {
    if (canPlay) startAutoPlay()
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

onBeforeUnmount(() => {
  const isAbandoned = isPlaying.value && !isAutoPlaying.value
  stopPlay()
  if (isAbandoned) emit('playAbandoned')
  // The watcher does not report this any more
  busy.value = false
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
  /* Room for the labels of the marks above the track. A parent that keeps
     clear of the slider (SpatialDisplayComponent) counts on this. */
  --datetime-slider-rail-height: 14px;
  position: relative;
  padding: var(--datetime-slider-rail-height)
    var(--datetime-slider-inline-padding) 0;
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

/* Takes only the room that is left, so the date of the slider loses nothing to
   it; it comes before what the data is (SliderDataInfo) */
.datetime-slider__unavailable {
  display: flex;
  flex: 1000 1 0;
  max-width: max-content;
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

.datetime-slider--narrow .datetime-slider__datefield {
  font-size: 0.875em;
}

.datetime-slider--narrow .now-tracking-control {
  gap: 2px;
}

.datetime-slider__date-time {
  display: flex;
  min-width: 0;
}

.datetime-slider__side {
  align-self: center;
  flex: none;
  min-width: 1.5em;
  border: 1px solid currentcolor;
  border-radius: var(--ui-radius-control);
  font-weight: 600;
  line-height: 1.4;
  text-align: center;
}

.datetime-slider__side--off,
.datetime-slider__datefield--off {
  color: var(--ui-muted);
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

/*
 * For touch 44px, up from the track: over the labels of the marks and 12px of
 * the map, as the buttons are just below it. The panel does not get higher.
 * The thumb needs no area of its own then, which would be over the buttons.
 */
.datetime-slider__track :deep([data-slot='slider-control'])::before {
  inset: auto 0 0;
  translate: none;
}

.datetime-slider__track :deep([data-slot='slider-thumb'])::before {
  content: none;
}

/* The colour strip, which is partly under it, tells its values to a mouse */
.datetime-slider__track--mouse :deep([data-slot='slider-control']) {
  position: static;
}

.datetime-slider__track--mouse :deep([data-slot='slider-control'])::before {
  content: none;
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

/* Low, in the row of labels above the track: a higher one would cover the
   legend. Shown on hover, while dragging and on keyboard use; not on
   :focus-within alone, a mouse press focuses the thumb too. Hover only counts
   with a pointer that can hover: a tap leaves the thumb hovered on a touch
   screen. */
.datetime-slider__thumb-label {
  bottom: calc(100% + 1px);
  height: 16px;
  padding-inline: 4px;
  font-size: 11px;
  background-color: var(--ui-surface);
  pointer-events: none;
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
  bottom: calc(100% + 11px + 16px + 4px);
  opacity: 1;
  visibility: visible;
}
</style>
