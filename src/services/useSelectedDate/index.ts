import {
  inject,
  type MaybeRefOrGetter,
  provide,
  type InjectionKey,
  computed,
  toValue,
} from 'vue'

type DateRefOrGetter = MaybeRefOrGetter<Date | undefined>

const SELECTED_DATE_KEY: InjectionKey<DateRefOrGetter> = Symbol('selectedDate')

const IS_BUSY_KEY: InjectionKey<MaybeRefOrGetter<boolean>> =
  Symbol('isSelectedDateBusy')

const IS_FOLLOWING_NOW_KEY: InjectionKey<MaybeRefOrGetter<boolean>> = Symbol(
  'isSelectedDateFollowingNow',
)

/**
 * Provide a selected date to the component tree.
 * @param date The selected date.
 * @param isBusy Whether the slider of the date plays or is dragged.
 * @param isFollowingNow Whether the date follows the current time.
 */
export function provideSelectedDate(
  date: DateRefOrGetter,
  isBusy: MaybeRefOrGetter<boolean> = false,
  isFollowingNow: MaybeRefOrGetter<boolean> = false,
) {
  provide(SELECTED_DATE_KEY, date)
  provide(IS_BUSY_KEY, isBusy)
  provide(IS_FOLLOWING_NOW_KEY, isFollowingNow)
}

/** Whether the slider of a parent component plays or is dragged. */
export function useIsProvidedDateBusy() {
  const isBusy = inject(IS_BUSY_KEY, false)
  return computed(() => toValue(isBusy))
}

/** Whether the date of a parent component follows the current time. */
export function useIsProvidedDateFollowingNow() {
  const isFollowingNow = inject(IS_FOLLOWING_NOW_KEY, false)
  return computed(() => toValue(isFollowingNow))
}

/** Whether a parent component provides the selected date. */
export function hasProvidedSelectedDate(): boolean {
  return inject(SELECTED_DATE_KEY, null) !== null
}

/**
 * Get the selected date from a parent component or use a fallback date.
 * @param fallbackDate The fallback date.
 * @returns The selected date.
 */
export function useSelectedDate(
  fallbackDate: DateRefOrGetter,
  inheritDate = true,
) {
  const injectedDate = inheritDate
    ? inject(SELECTED_DATE_KEY, fallbackDate)
    : fallbackDate

  const selectedDate = computed(() => toValue(injectedDate))

  const dateTimeSliderEnabled = computed(() => {
    const hasInjectedDate =
      inheritDate && inject(SELECTED_DATE_KEY, null) !== null
    return !hasInjectedDate
  })

  return {
    selectedDate,
    dateTimeSliderEnabled,
  }
}
