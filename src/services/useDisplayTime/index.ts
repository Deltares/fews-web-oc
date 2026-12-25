import {
  computed,
  inject,
  onScopeDispose,
  ref,
  shallowRef,
  watch,
  watchEffect,
  type ComputedRef,
  type Ref,
} from 'vue'
import { routeLocationKey, routerKey } from 'vue-router'
import { refDebounced } from '@vueuse/core'
import {
  TIME_QUERY,
  timeFromQuery,
  timeToQuery,
  withTime,
} from '@/lib/dashboard/fullDisplay'

// The time of the display that has the time slider now, as for the URL
const currentTime = shallowRef<{ owner: symbol; time: string | undefined }>()

/** How long the time has to stay the same before it is written to the URL */
const REST_MS = 400

export interface DisplayTime {
  /** The date the display shows: one of its own dates */
  selectedDate: Ref<Date | undefined>
  doFollowNow: Ref<boolean>
  /**
   * The time that was asked for in the URL, until the user chooses a time.
   * The display shows the nearest date it has; the way back keeps this one.
   */
  requestedDate: Ref<Date | undefined>
  /** The slider plays or is dragged: the time is not yet chosen */
  isBusy: Ref<boolean>
}

/**
 * The time of a display with a time slider of its own. Bind all four to the
 * `DateTimeSlider`.
 *
 * The display starts at `time` of the URL query and does not follow the
 * current time then; without it the display follows the current time. While
 * the display is there, links to another display can take its time along, see
 * `useCurrentDisplayTime`.
 *
 * A URL with a `time` stays true: when the user has chosen another time and
 * the slider rests, the URL gets that time, and it loses the time when the
 * display follows the current time again. A URL without `time` gets none.
 *
 * @param ownsTime false for a display that gets its time from a parent, such
 * as a panel of a dashboard: it neither reads the URL nor reports its time.
 * @param fallbackDate the date to start at without a time in the URL.
 */
export function useDisplayTime(
  ownsTime: boolean,
  fallbackDate?: Date,
): DisplayTime {
  // Injected and not useRoute(): a display also works without a router
  const route = ownsTime ? inject(routeLocationKey, null) : null
  const router = ownsTime ? inject(routerKey, null) : null
  const initialDate = route ? timeFromQuery(route.query) : undefined
  const selectedDate = ref<Date | undefined>(initialDate ?? fallbackDate)
  const doFollowNow = ref(initialDate === undefined)
  const requestedDate = ref<Date | undefined>(initialDate)
  const isBusy = ref(false)
  if (!ownsTime) return { selectedDate, doFollowNow, requestedDate, isBusy }

  // What was asked for goes on as it is, not as the nearest date of here
  const time = computed(() =>
    timeToQuery(requestedDate.value ?? selectedDate.value, doFollowNow.value),
  )

  const owner = Symbol('displayTime')
  watchEffect(() => {
    currentTime.value = { owner, time: time.value }
  })
  // The next display may have taken over already
  onScopeDispose(() => {
    if (currentTime.value?.owner === owner) currentTime.value = undefined
  })

  if (route && router) {
    const restingTime = refDebounced(time, REST_MS)
    watch([restingTime, isBusy], ([resting, busy]) => {
      if (busy || resting !== time.value) return
      const inUrl = route.query[TIME_QUERY]
      if (inUrl === undefined || inUrl === resting) return
      void router.replace({
        query: withTime(route.query, resting),
        hash: route.hash,
      })
    })
  }

  return { selectedDate, doFollowNow, requestedDate, isBusy }
}

/**
 * The time of the current display for the URL query of a link: undefined
 * when the display follows the current time. A display without a time slider
 * passes on the time it was opened with.
 */
export function useCurrentDisplayTime(): ComputedRef<string | undefined> {
  const route = inject(routeLocationKey, null)
  return computed(() => {
    const current = currentTime.value
    if (current) return current.time
    const date = route ? timeFromQuery(route.query) : undefined
    return timeToQuery(date, false)
  })
}
