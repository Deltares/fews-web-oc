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
  useRoute,
  useRouter,
} from 'vue-router'
import { refDebounced } from '@vueuse/core'
import {
  TIME_QUERY,
  timeFromQuery,
  timeToQuery,
  withTime,
} from '@/lib/dashboard/fullDisplay'
import { findNearestDateIndex } from '@/lib/utils/dates'
import { forgetFormerTimes, useFormerTimes } from './formerTimes'

/**
 * The time that the user chose, as for the URL: in a time slider, or by an
 * address with a time. Undefined while the current time is followed, and at a
 * time that the user did not choose. The steps of an animation are not chosen.
 * Each display with a time slider starts at it, whatever was shown in between.
 * It is only in memory: a reload, a new tab and signing in start with the
 * address.
 */
export const chosenTime = shallowRef<string>()

// The URL that a display is writing its time to
let ownUrl: string | undefined

/** How long the time has to stay the same before it is written to the URL */
const REST_MS = 400

export interface DisplayTime {
  /** The date the display shows: one of its own dates */
  selectedDate: Ref<Date | undefined>
  doFollowNow: Ref<boolean>
  /**
   * The time that was asked for, in the URL or chosen in another display,
   * until the user chooses a time here. The display shows the nearest date it
   * has; links and the way back keep this one.
   */
  requestedDate: Ref<Date | undefined>
  /** The slider plays or is dragged: the time is not yet chosen */
  isBusy: Ref<boolean>
  /**
   * The user did not choose the time that stays: it is not in the URL, nor in
   * links to another display, until the user chooses one.
   */
  isHeld: Ref<boolean>
  /** Stops following without a choice of the user, as for a run */
  holdTime: () => void
  /** The user chose the time that is shown */
  chooseTime: () => void
  /** The slider is gone while it played: back to the time chosen before */
  dropPlayedTime: () => void
  /**
   * Goes to the nearest of the dates that the display has, as the slider does.
   * The slider is later: the display would load both times. A slider that
   * plays or is dragged goes on by itself, and would stop here.
   */
  goToNearest: (dates: Date[] | undefined) => void
  /**
   * Follows the current time again, when it was `holdTime` that stopped that
   * and the user has not chosen a time since.
   */
  releaseTime: () => void
}

/**
 * The time of a display with a time slider of its own. Bind `selectedDate`,
 * `doFollowNow`, `requestedDate`, `isBusy` (as `busy`), `isHeld` (as `held`)
 * and `dropPlayedTime` (on `playAbandoned`) to the `DateTimeSlider`.
 *
 * The display starts at `time` of the URL query, or else at the time that the
 * user chose before, see `chosenTime`. Without both it follows the current time.
 *
 * The URL stays true: when the user has chosen a time and the slider rests, the
 * URL gets that time, and it loses the time when the display follows the
 * current time again.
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
  const former = ownsTime && chosenTime.value
  const initialDate =
    (route ? timeFromQuery(route.query) : undefined) ??
    (former ? new Date(former) : undefined)
  const selectedDate = ref<Date | undefined>(initialDate ?? fallbackDate)
  const doFollowNow = ref(initialDate === undefined)
  const requestedDate = ref<Date | undefined>(initialDate)
  const isBusy = ref(false)
  const isHeld = ref(false)
  /** `holdTime` has stopped the following */
  let isStoppedByHold = false
  // The nearest date of the next layer, run or node does not take the place of
  // the time that was chosen
  function keepChosenTime() {
    if (doFollowNow.value || isHeld.value || isBusy.value) return
    requestedDate.value ??= selectedDate.value
    // A map without times shows none
    selectedDate.value ??= requestedDate.value
  }
  function holdTime() {
    if (!doFollowNow.value) {
      keepChosenTime()
      return
    }
    doFollowNow.value = false
    isHeld.value = true
    isStoppedByHold = true
  }
  const chooseTime = () => {
    isHeld.value = false
  }
  function dropPlayedTime() {
    if (!ownsTime) return
    const former = chosenTime.value
    requestedDate.value = former ? new Date(former) : undefined
    if (!former) doFollowNow.value = true
  }
  function goToNearest(dates: Date[] | undefined) {
    const date = requestedDate.value ?? selectedDate.value
    if (!ownsTime || doFollowNow.value || isBusy.value) return
    if (!date || !dates?.length) return
    const nearest = dates[findNearestDateIndex(dates, date)]
    if (nearest.getTime() === selectedDate.value?.getTime()) return
    selectedDate.value = nearest
  }
  function releaseTime() {
    if (!isStoppedByHold || !isHeld.value) return
    requestedDate.value = undefined
    doFollowNow.value = true
    chooseTime()
  }
  // Following again, by whatever means: a later stop is of the user
  watch(doFollowNow, (isFollowing) => {
    if (isFollowing) isStoppedByHold = false
  })
  const display: DisplayTime = {
    selectedDate,
    doFollowNow,
    requestedDate,
    isBusy,
    isHeld,
    holdTime,
    chooseTime,
    dropPlayedTime,
    goToNearest,
    releaseTime,
  }
  if (!ownsTime) return display
  watch(doFollowNow, (isFollowing) => {
    if (!isFollowing) return
    chooseTime()
    forgetFormerTimes()
  })

  // What was asked for goes on as it is, not as the nearest date of here
  const time = computed(() =>
    timeToQuery(
      requestedDate.value ?? selectedDate.value,
      doFollowNow.value || isHeld.value,
    ),
  )

  watchEffect(() => {
    if (!isBusy.value) chosenTime.value = time.value
  })

  if (route && router) {
    keepUrlTrue(route, router, time, display, (isOtherNode) => {
      // The time of a run is not for the next node
      if (isHeld.value && isOtherNode) doFollowNow.value = true
      keepChosenTime()
    })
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
  onNavigated: (isOtherNode: boolean) => void,
) {
  // The navigation of someone else that is under way: an update of the URL now
  // would cancel it
  let pending: RouteLocationNormalized | undefined
  // The time this display wrote to the URL last
  let written: unknown = route.query[TIME_QUERY]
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
    // The chosen time already, such as before going to another node and back
    if (inUrl === time.value) return
    const date = timeFromQuery(route.query)
    if (!date) return
    display.requestedDate.value = date
    display.selectedDate.value = date
    display.doFollowNow.value = false
    // Also after a time that came with a run
    display.chooseTime()
  }

  // The view of a display is used again for the next node
  let node = nodeOf(route)
  function isOtherNode(to: RouteLocationNormalized): boolean {
    const former = node
    node = nodeOf(to) ?? node
    return node !== former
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
      if (!failure) onNavigated(isOtherNode(to))
      takeOverUrl()
      // An update that was skipped is made up for when the user stays here
      updateUrl()
    }),
    router.onError(() => {
      pending = undefined
    }),
  ]
  onScopeDispose(() => stops.forEach((stop) => stop()))
  // The time that was chosen in another display
  if (written === undefined) updateUrl()
}

/** The node a route shows; undefined for a route that is not of a node. */
function nodeOf(route: RouteLocationNormalized): string | undefined {
  const nodeId = [route.params.nodeId].flat().filter(Boolean)
  if (nodeId.length === 0) return undefined
  return [route.params.topologyId, ...nodeId].flat().join('/')
}

/**
 * Takes over a time in the address of any page, also of a display without a
 * time slider: it is chosen for the next display. Call it once, in the setup of
 * the app.
 */
export function useTimeOfAddress() {
  const route = useRoute()
  // Before anything reads the address of an entry of the history
  useFormerTimes(useRouter())
  watch(
    () => route.query[TIME_QUERY],
    () => {
      // The user can be at another time than the one that is written now
      if (route.fullPath === ownUrl) return
      const time = timeToQuery(timeFromQuery(route.query), false)
      if (time) chosenTime.value = time
    },
    // Before the next display starts
    { immediate: true, flush: 'sync' },
  )
}
