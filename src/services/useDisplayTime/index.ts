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
import {
  isNavigationFailure,
  matchedRouteKey,
  NavigationFailureType,
  routeLocationKey,
  routerKey,
  type RouteLocationNormalized,
  type RouteLocationNormalizedLoaded,
  type Router,
} from 'vue-router'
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
  /**
   * Stops following without a choice of the user, as for a run: the time that
   * stays is not written to the URL until `chooseTime`.
   */
  holdTime: () => void
  /** The user chose the time that is shown */
  chooseTime: () => void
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
 * The URL stays true: when the user has chosen a time and the slider rests, the
 * URL gets that time, and it loses the time when the display follows the
 * current time again.
 *
 * The time of the URL belongs to the node: when the user goes on to another
 * node without `time` in its URL, it is forgotten and the display follows
 * the current time again. On the same node the time stays when `time`
 * disappears from the URL.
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
  const isHeld = ref(false)
  function holdTime() {
    if (!doFollowNow.value) return
    doFollowNow.value = false
    isHeld.value = true
  }
  const chooseTime = () => {
    isHeld.value = false
  }
  const display: DisplayTime = {
    selectedDate,
    doFollowNow,
    requestedDate,
    isBusy,
    holdTime,
    chooseTime,
  }
  if (!ownsTime) return display
  watch(doFollowNow, (isFollowing) => {
    if (isFollowing) chooseTime()
  })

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
    const chosenTime = computed(() =>
      isHeld.value && !requestedDate.value ? undefined : time.value,
    )
    keepUrlTrue(route, router, chosenTime, display)
  }

  return display
}

/**
 * Writes the time of the display to the URL, and takes over a `time` that
 * someone else puts in the URL.
 */
function keepUrlTrue(
  route: RouteLocationNormalizedLoaded,
  router: Router,
  time: ComputedRef<string | undefined>,
  display: DisplayTime,
) {
  // The navigation of someone else that is under way, and the URL of the
  // own one. An update of the URL now would cancel the other navigation.
  let pending: RouteLocationNormalized | undefined
  let ownUrl: string | undefined
  // The time this display wrote to the URL last
  let written: unknown = route.query[TIME_QUERY]
  // The times in a URL that the user chose here by hand. The back button
  // of the browser brings one back as the time of the URL, and it is still
  // a time the user chose then. Never emptied: the entries of the history
  // they are in stay as well.
  const chosen = new Set<unknown>()
  // The page of this display. A display that is left is still there while the
  // next page loads, and must not give its time to that page.
  const page = inject(matchedRouteKey, null)?.value ?? route.matched[0]

  const restingTime = refDebounced(time, REST_MS)
  function updateUrl() {
    const resting = restingTime.value
    if (display.isBusy.value || resting !== time.value || pending) return
    const inUrl = route.query[TIME_QUERY]
    if (inUrl === resting || (page && !route.matched.includes(page))) return
    const target = router.resolve({
      query: withTime(route.query, resting),
      hash: route.hash,
    })
    ownUrl = target.fullPath
    written = resting
    if (!display.requestedDate.value) chosen.add(resting)
    void router.replace(target).finally(() => {
      if (ownUrl === target.fullPath) ownUrl = undefined
    })
  }
  watch([restingTime, display.isBusy], updateUrl)

  // Another time in the URL that is not from here, such as by the back
  // button of the browser, is the time that is asked for now
  function takeOverUrl() {
    const inUrl = route.query[TIME_QUERY]
    if (inUrl === written) return
    written = inUrl
    // The time that is shown already, such as one the user chose before
    // going to another node and back: not a request
    if (inUrl === time.value) {
      if (!display.requestedDate.value) chosen.add(inUrl)
      return
    }
    const date = timeFromQuery(route.query)
    if (!date) return
    display.requestedDate.value = date
    display.selectedDate.value = date
    display.doFollowNow.value = false
  }

  // The view of a display is used again for the next node. Without a time
  // in its URL that node is opened as from anywhere else: the time that was
  // asked for in the URL of the node before is forgotten, and the display
  // follows the current time again. A time the user chose by hand stays, as
  // it does without a time in the URL.
  let node = nodeOf(route)
  function forgetOnAnotherNode(to: RouteLocationNormalized) {
    const next = nodeOf(to)
    if (next === undefined || next === node) return
    node = next
    if (to.query[TIME_QUERY] !== undefined) return
    written = undefined
    const requested = display.requestedDate.value
    if (requested === undefined) return
    display.requestedDate.value = undefined
    // Chosen by hand before, and brought back by the browser: it stays
    if (chosen.has(timeToQuery(requested, false))) return
    display.doFollowNow.value = true
  }

  const stops = [
    router.beforeEach((to) => {
      if (to.fullPath !== ownUrl) pending = to
    }),
    router.afterEach((to, _from, failure) => {
      // A redirect back to where the user is ends as a duplicate, with
      // another target than the navigation started with
      const isDuplicate = isNavigationFailure(
        failure,
        NavigationFailureType.duplicated,
      )
      if (pending !== to && !isDuplicate) return
      pending = undefined
      if (!failure) forgetOnAnotherNode(to)
      takeOverUrl()
      // An update that was skipped is made up for when the user stays here
      updateUrl()
    }),
    router.onError(() => {
      pending = undefined
    }),
  ]
  onScopeDispose(() => stops.forEach((stop) => stop()))
}

/** The node a route shows; undefined for a route that is not of a node. */
function nodeOf(route: RouteLocationNormalized): string | undefined {
  const nodeId = [route.params.nodeId].flat().filter(Boolean)
  if (nodeId.length === 0) return undefined
  return [route.params.topologyId, ...nodeId].flat().join('/')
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
