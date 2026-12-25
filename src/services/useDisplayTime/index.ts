import {
  computed,
  inject,
  onScopeDispose,
  ref,
  shallowRef,
  watchEffect,
  type ComputedRef,
  type Ref,
} from 'vue'
import { routeLocationKey } from 'vue-router'
import { timeFromQuery, timeToQuery } from '@/lib/dashboard/fullDisplay'

interface CurrentTime {
  owner: symbol
  date: Date | undefined
  followNow: boolean
}

// The time of the display that has the time slider now
const currentTime = shallowRef<CurrentTime>()

export interface DisplayTime {
  selectedDate: Ref<Date | undefined>
  doFollowNow: Ref<boolean>
}

/**
 * The time of a display with a time slider of its own.
 *
 * The display starts at `time` of the URL query and does not follow the
 * current time then; without it the display follows the current time. While
 * the display is there, links to another display can take its time along, see
 * `useCurrentDisplayTime`.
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
  const initialDate = route ? timeFromQuery(route.query) : undefined
  const selectedDate = ref<Date | undefined>(initialDate ?? fallbackDate)
  const doFollowNow = ref(initialDate === undefined)

  if (ownsTime) {
    const owner = Symbol('displayTime')
    watchEffect(() => {
      currentTime.value = {
        owner,
        date: selectedDate.value,
        followNow: doFollowNow.value,
      }
    })
    // The next display may have taken over already
    onScopeDispose(() => {
      if (currentTime.value?.owner === owner) currentTime.value = undefined
    })
  }

  return { selectedDate, doFollowNow }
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
    if (current) return timeToQuery(current.date, current.followNow)
    const date = route ? timeFromQuery(route.query) : undefined
    return timeToQuery(date, false)
  })
}
