import { computed } from 'vue'
import { refDebounced } from '@vueuse/core'
import type { DurationLikeObject } from 'luxon'
import { useI18n } from 'vue-i18n'
import {
  formatOpenPeriod,
  formatPeriodDuration,
  formatPeriodRange,
  formatPeriodTime,
  getPeriodPrecision,
  getPresetPrecision,
} from '@/lib/TimeControl/periodLabel'
import type { TimeWindow } from '@/lib/TimeControl/requestWindow'
import { toExclusiveEnd } from '@/lib/TimeControl/stepPeriod'
import { usePeriodUse } from '@/services/usePeriodUse'
import { useSystemTimeLabel } from '@/services/useSystemTimeLabel'
import { useSystemTimeStore } from '@/stores/systemTime'

/** Between two displays the period is not in use for a moment */
const UNUSED_DELAY_MS = 500

/** An offset of 0; without an offset the display has its own start or end */
function isNow(offset: DurationLikeObject | undefined): boolean {
  return !!offset && Object.values(offset).every((value) => !value)
}

/** The texts about the period of the header, for the app bar and its menus */
export function useSelectedPeriodLabel() {
  const { t, locale } = useI18n()
  const store = useSystemTimeStore()
  const { isPeriodUsed, displayPeriod } = usePeriodUse()

  const isUsed = refDebounced(isPeriodUsed, () =>
    isPeriodUsed.value ? 0 : UNUSED_DELAY_MS,
  )

  /** Custom without dates does nothing yet: the default still applies */
  const isDefault = computed(
    () =>
      store.selectedInterval === 'default' ||
      (store.selectedInterval === 'custom' &&
        !store.startTime &&
        !store.endTime),
  )
  const isCustom = computed(
    () => store.selectedInterval === 'custom' && !isDefault.value,
  )

  const customEnd = computed(
    () => store.endTime && toExclusiveEnd(store.endTime),
  )

  /**
   * The period in use, with an exclusive end. A side that is not chosen is the
   * one of the display, when that is known.
   */
  const shownPeriod = computed<TimeWindow>(() => {
    const [displayStart, displayEnd] = displayPeriod.value ?? []
    const endTime = store.endTime ?? displayEnd
    return {
      startTime: store.startTime ?? displayStart,
      endTime: endTime && toExclusiveEnd(endTime),
    }
  })

  /** With one side only: the other is the one of each display */
  function formatHalfPeriod(start?: Date | string, end?: Date | string) {
    const toText = (side: Date | string) =>
      typeof side === 'string'
        ? side
        : formatPeriodTime(side, locale.value, store.systemTime)
    if (start) return t('timeControl.fromDate', { date: toText(start) })
    if (end) return t('timeControl.untilDate', { date: toText(end) })
    return t('timeControl.defaultPeriod')
  }

  const customDates = computed(() => {
    const { startTime, systemTime } = store
    const endTime = customEnd.value
    if (startTime && endTime) {
      return formatPeriodRange(
        startTime,
        endTime,
        locale.value,
        getPeriodPrecision(startTime, endTime),
        systemTime,
      )
    }
    return formatHalfPeriod(startTime, store.endTime)
  })

  // With the time of day, as a preset does not start or end at midnight
  const presetDates = computed(() => {
    const interval = store.selectedInterval
    if (typeof interval !== 'object') return ''
    const now = t('timeControl.now')
    if (!interval.start || !interval.end) {
      return formatHalfPeriod(
        isNow(interval.start) ? now : store.startTime,
        isNow(interval.end) ? now : store.endTime,
      )
    }
    const startTime = isNow(interval.start) ? undefined : store.startTime
    const endTime = isNow(interval.end) ? undefined : store.endTime
    return startTime && endTime
      ? formatPeriodRange(
          startTime,
          endTime,
          locale.value,
          'time',
          store.systemTime,
        )
      : formatOpenPeriod(
          startTime,
          endTime,
          locale.value,
          now,
          'time',
          store.systemTime,
        )
  })

  /** The true ends of the period, e.g. `20 Dec, 09:31 – now` */
  const dates = computed(() => {
    if (isDefault.value) return undefined
    return isCustom.value ? customDates.value : presetDates.value
  })

  /** The name of a preset or the dates; undefined for the default */
  const name = computed(() => {
    const interval = store.selectedInterval
    if (isDefault.value || typeof interval !== 'object') return dates.value
    return 'label' in interval &&
      typeof interval.label === 'string' &&
      interval.label
      ? interval.label
      : t('timeControl.runningWindow')
  })

  /** The dates, for a custom period with its length */
  const description = computed(() => {
    const { startTime } = store
    const endTime = customEnd.value
    if (!isCustom.value || !startTime || !endTime) return dates.value
    const duration = formatPeriodDuration(startTime, endTime, locale.value)
    return duration ? `${dates.value} · ${duration}` : dates.value
  })

  /** What the default is on this display */
  const defaultDescription = computed(() => {
    if (!displayPeriod.value) return t('timeControl.defaultPeriod')
    const [start, end] = displayPeriod.value
    const period = formatPeriodRange(
      start,
      end,
      locale.value,
      getPresetPrecision(start, end),
      store.systemTime,
    )
    return t('timeControl.displayPeriod', { period })
  })

  const usage = computed(() =>
    isUsed.value
      ? t('timeControl.usedByCharts')
      : t('timeControl.notUsedOnDisplay'),
  )

  /** Only for a fixed period, as a preset moves with the system time */
  const isWithoutNow = computed(() => {
    const { startTime, endTime, systemTime } = store
    if (!isCustom.value) return false
    return (
      (!!startTime && systemTime < startTime) ||
      (!!endTime && systemTime > endTime)
    )
  })

  const icon = computed(() => {
    if (isWithoutNow.value) return 'mdi-calendar-alert'
    if (isCustom.value) return 'mdi-calendar-range'
    return store.isRunningWindow ? 'mdi-update' : 'mdi-clock-outline'
  })

  return {
    isDefault,
    isCustom,
    isUsed,
    displayPeriod,
    shownPeriod,
    name,
    dates,
    description,
    defaultDescription,
    usage,
    isWithoutNow,
    icon,
  }
}

/** The name of a preset is cut in the app bar at about this length */
const MAX_NAME_LENGTH = 16

/**
 * How many characters the app bar shows next to the usual time, for what has
 * to give way to them.
 */
export function useTimeControlLength() {
  const { t } = useI18n()
  const { name, isCustom } = useSelectedPeriodLabel()
  const { label, isOtherTime } = useSystemTimeLabel()
  return computed(() => {
    const nameLength = name.value?.length ?? 0
    const period = isCustom.value
      ? nameLength
      : Math.min(nameLength, MAX_NAME_LENGTH)
    const icon = 3
    return (
      (period && period + 2) +
      (isOtherTime.value
        ? t('timeControl.fewsTime').length + label.value.length - 4 + icon
        : 0) +
      // Always, or a failed synchronisation changes the views for a moment
      icon
    )
  })
}
