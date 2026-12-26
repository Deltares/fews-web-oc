import type { Map, MapMouseEvent, MapTouchEvent, Point } from 'maplibre-gl'
import {
  onBeforeUnmount,
  shallowRef,
  toValue,
  watch,
  type MaybeRefOrGetter,
} from 'vue'
import type { Place } from '@/lib/map/locationAt'

/** So long the pointer rests on a location before it is told about */
export const OPEN_MS = 150
/** So long the pointer has to get from the location to the card */
export const CLOSE_MS = 300
/** The same as for the tooltips of the app */
const HOLD_MS = 500
/** How far a finger may drift during that, in px */
const DRIFT = 10
/** A finger covers more than one point, in px */
const FINGER = 12
/** A map with many locations is not asked at each move of the pointer */
const QUERY_MS = 40
/** After a tap the browser sends the events of a mouse too */
const AFTER_TOUCH_MS = 1000

export interface PointedLocation {
  locationId: string
  /** Where the pointer is; not known for the keyboard */
  at?: Place
  /** `list`: a row of the list was pressed, which has closed after that */
  by: 'mouse' | 'touch' | 'keyboard' | 'list'
}

/** A new object each time, as the same location can be asked for again */
export type AskedLocation = Pick<PointedLocation, 'locationId'> & {
  by: 'keyboard' | 'list'
}

interface Options {
  map: Map | undefined
  enabled: MaybeRefOrGetter<boolean>
  /** The id of the location at a place, with room around it for a finger */
  findAt: (point: Point, slack?: number) => string | undefined
  /** Whether another tool of the map uses this place */
  isInUse: (point: Point) => boolean
  /** The location that was asked for in the list */
  asked: MaybeRefOrGetter<AskedLocation | undefined>
  isInCard: (target: EventTarget | null) => boolean
}

/**
 * The location that the user points at: with the mouse on it, with a finger
 * held on it, or in a list. It never takes a click or tap on the map.
 */
export function usePointedLocation(options: Options) {
  const { map } = options
  const pointed = shallowRef<PointedLocation>()

  let opening: ReturnType<typeof setTimeout> | undefined
  let closing: ReturnType<typeof setTimeout> | undefined
  /** The location that will be told about when the pointer stays there */
  let candidate: string | undefined
  /** Closed by the user: only told about again after the pointer left it */
  let dismissed: string | undefined

  function stopTimers() {
    clearTimeout(opening)
    clearTimeout(closing)
    closing = undefined
    candidate = undefined
  }
  function open(location: PointedLocation) {
    stopTimers()
    pointed.value = location
  }
  function close() {
    stopTimers()
    pointed.value = undefined
  }
  /** The next one can be on its way */
  function closeLeft() {
    closing = undefined
    pointed.value = undefined
  }
  function dismiss() {
    dismissed = pointed.value?.locationId ?? candidate
    close()
  }

  function onHover(locationId: string | undefined, at: Place) {
    if (locationId !== dismissed) dismissed = undefined
    const isShown = !!locationId && locationId === pointed.value?.locationId
    if (isShown || (locationId && locationId === dismissed)) {
      stopTimers()
      return
    }
    const isLeaving = pointed.value?.by === 'mouse'
    if (isLeaving) closing ??= setTimeout(closeLeft, CLOSE_MS)
    if (locationId === candidate) return
    clearTimeout(opening)
    candidate = locationId
    if (locationId) {
      // What is on the way to the card does not take its place
      opening = setTimeout(
        () => open({ locationId, at, by: 'mouse' }),
        isLeaving ? CLOSE_MS : OPEN_MS,
      )
    }
  }

  const canPoint = (point: Point) =>
    toValue(options.enabled) && !options.isInUse(point)

  let touchedAt = Number.NEGATIVE_INFINITY
  let queriedAt = Number.NEGATIVE_INFINITY
  let query: ReturnType<typeof setTimeout> | undefined
  function onMouseMove(event: MapMouseEvent) {
    clearTimeout(query)
    if (performance.now() - touchedAt < AFTER_TOUCH_MS) return
    // On the card, which stays to be read
    if (options.isInCard(event.originalEvent.target)) {
      stopTimers()
      return
    }
    // The map is being dragged
    if (event.originalEvent.buttons) return
    const look = () => {
      queriedAt = performance.now()
      const { point, lngLat } = event
      onHover(canPoint(point) ? options.findAt(point) : undefined, lngLat)
    }
    const wait = queriedAt + QUERY_MS - performance.now()
    if (wait > 0) query = setTimeout(look, wait)
    else look()
  }
  function onMouseOut(event: MapMouseEvent) {
    clearTimeout(query)
    onHover(undefined, event.lngLat)
  }
  function onMouseDown() {
    clearTimeout(query)
    dismiss()
  }
  function onMoveStart() {
    // The icon goes away from under the pointer
    if (pointed.value?.by === 'mouse' || candidate) close()
  }

  // Touch: a long press. A tap is for the chart
  let holding: ReturnType<typeof setTimeout> | undefined
  let start: Point | undefined
  /** This touch opened the card, so it is no tap */
  let isUsed = false
  /** A finger is on a location, so the browser shows no menu */
  let isOnLocation = false

  function onTouchStart(event: MapTouchEvent) {
    touchedAt = performance.now()
    clearTimeout(holding)
    clearTimeout(query)
    isUsed = false
    isOnLocation = false
    close()
    if (event.originalEvent.touches.length > 1) return
    const { point, lngLat } = event
    const locationId = canPoint(point)
      ? options.findAt(point, FINGER)
      : undefined
    if (!locationId) return
    start = point
    isOnLocation = true
    holding = setTimeout(() => {
      isUsed = true
      open({ locationId, at: lngLat, by: 'touch' })
    }, HOLD_MS)
  }
  function onTouchMove({ point }: MapTouchEvent) {
    if (start && point.dist(start) > DRIFT) clearTimeout(holding)
  }
  function onTouchEnd({ originalEvent }: MapTouchEvent) {
    touchedAt = performance.now()
    clearTimeout(holding)
    isOnLocation = false
    // Then the browser does not make a click of it
    if (isUsed && originalEvent.cancelable) originalEvent.preventDefault()
    isUsed = false
  }
  function onTouchCancel() {
    clearTimeout(holding)
    isOnLocation = false
    isUsed = false
  }
  function onContextMenu(event: Event) {
    const isHeld =
      pointed.value?.by !== 'mouse' && options.isInCard(event.target)
    if (!isOnLocation && !isHeld) return
    event.preventDefault()
    event.stopPropagation()
  }

  // Before the panel or dialog that Escape would close otherwise
  function onKeydown(event: KeyboardEvent) {
    if (event.key !== 'Escape' || !pointed.value) return
    event.preventDefault()
    event.stopPropagation()
    dismiss()
  }

  watch(
    () => toValue(options.asked),
    (asked) => {
      if (asked && toValue(options.enabled)) open(asked)
      else if (pointed.value?.by === 'keyboard') close()
    },
  )
  watch(
    () => toValue(options.enabled),
    (enabled) => {
      if (!enabled) close()
    },
  )

  const container = map?.getCanvasContainer()
  map?.on('mousemove', onMouseMove)
  map?.on('mouseout', onMouseOut)
  map?.on('mousedown', onMouseDown)
  map?.on('movestart', onMoveStart)
  map?.on('touchstart', onTouchStart)
  map?.on('touchmove', onTouchMove)
  map?.on('touchend', onTouchEnd)
  map?.on('touchcancel', onTouchCancel)
  container?.addEventListener('contextmenu', onContextMenu, true)
  globalThis.addEventListener('keydown', onKeydown, true)

  onBeforeUnmount(() => {
    close()
    clearTimeout(query)
    clearTimeout(holding)
    map?.off('mousemove', onMouseMove)
    map?.off('mouseout', onMouseOut)
    map?.off('mousedown', onMouseDown)
    map?.off('movestart', onMoveStart)
    map?.off('touchstart', onTouchStart)
    map?.off('touchmove', onTouchMove)
    map?.off('touchend', onTouchEnd)
    map?.off('touchcancel', onTouchCancel)
    container?.removeEventListener('contextmenu', onContextMenu, true)
    globalThis.removeEventListener('keydown', onKeydown, true)
  })

  return { pointed, close, dismiss }
}
