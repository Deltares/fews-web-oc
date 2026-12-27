import {
  computed,
  inject,
  onActivated,
  onDeactivated,
  onScopeDispose,
  ref,
  shallowReactive,
  toValue,
  watchEffect,
  type InjectionKey,
  type MaybeRefOrGetter,
} from 'vue'

export type Period = [Date, Date]

/**
 * Provided by what keeps a time series window mounted while another display
 * has taken its place: whether the window is hidden
 */
export const isWindowHiddenKey: InjectionKey<MaybeRefOrGetter<boolean>> =
  Symbol('isWindowHidden')

/** The displays on the page that use the period of the header now */
const users = shallowReactive(new Map<symbol, Period | undefined>())

/**
 * Declares that a component uses the period of the header, such as a chart or
 * a table. The header says so, and shows the period of the display.
 * @param isUsed - Whether the component uses the period now.
 * @param displayPeriod - The period of the display itself, which it shows
 * with the default period.
 */
export function useHeaderPeriod(
  isUsed: MaybeRefOrGetter<boolean>,
  displayPeriod: MaybeRefOrGetter<Period | undefined>,
): void {
  const user = Symbol('period')
  // In <KeepAlive>, a component that is not shown does not count
  const isShown = ref(true)
  const isWindowHidden = inject(isWindowHiddenKey, false)
  onActivated(() => (isShown.value = true))
  onDeactivated(() => (isShown.value = false))

  watchEffect(() => {
    if (isShown.value && !toValue(isWindowHidden) && toValue(isUsed)) {
      users.set(user, toValue(displayPeriod))
    } else {
      users.delete(user)
    }
  })
  onScopeDispose(() => users.delete(user))
}

const toMinutes = (period: Period) =>
  period.map((date) => Math.floor(date.getTime() / 60_000)).join()

/** Whether the page uses the period of the header, and its own period */
export function usePeriodUse() {
  const isPeriodUsed = computed(() => users.size > 0)
  /** Undefined when it is not known or the displays have several periods */
  const displayPeriod = computed<Period | undefined>(() => {
    const [first, ...others] = users.values()
    if (!first) return undefined
    const isShared = others.every(
      (other) => other && toMinutes(other) === toMinutes(first),
    )
    return isShared ? first : undefined
  })
  return { isPeriodUsed, displayPeriod }
}
