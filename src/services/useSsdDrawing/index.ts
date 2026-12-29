import {
  computed,
  onScopeDispose,
  ref,
  shallowRef,
  toValue,
  watch,
  type MaybeRefOrGetter,
} from 'vue'
import { getDrawingTime, type Drawing } from '@/lib/ssd/drawingStatus'
import { systemTimeAuthority } from '@/services/system-time'

/** So long the time stays the same before it takes the place of a request */
const REST_MS = 500
/** At least so long between two requests, also with a fast server */
const GAP_MS = 250
/** A drawing that was asked for so recently is not refreshed */
const RECENT_MS = 10_000
/**
 * The drawing of a fixed time is refreshed every five minutes, at the regular
 * refresh of each minute that is nearest to that
 */
const FIXED_TIME_REFRESH_MS = 4.5 * 60_000
/** Longer ago than any regular refresh, or this would be said at each of them */
const OLD_MS = 5.5 * 60_000

/** The displays on a page do not all refresh at the same moment */
const SPREAD_MS = 500
const SPREAD_STEPS = 10
let displayCount = 0

interface Options {
  panelId: MaybeRefOrGetter<string>
  /** The address of the drawing to show; undefined while that is not known */
  wanted: MaybeRefOrGetter<string | undefined>
  /** The time plays or is dragged */
  isTimeBusy: MaybeRefOrGetter<boolean>
  /** The drawing is the latest one, or of a time that follows now */
  isLive: MaybeRefOrGetter<boolean>
  /** Nobody can see the drawing: nothing loads until somebody does */
  isHidden: MaybeRefOrGetter<boolean>
  /** Loads the drawing that was asked for again, from the server */
  reload: () => Promise<void> | undefined
}

/**
 * Decides which drawing a schematic display asks for, and keeps track of what
 * is really drawn.
 *
 * The web component draws only the answer of the latest request. A time that
 * changes faster than the server answers would therefore never draw anything.
 * So a request gets to answer first while the time keeps changing, and then the
 * drawing goes on to the time of that moment.
 */
export function useSsdDrawing(options: Options) {
  /** The address that the web component has */
  const asked = shallowRef<string>()
  const drawn = shallowRef<Drawing>()
  /** What could not be loaded, since the last drawing */
  const failed = shallowRef<string>()
  const isUnanswered = ref(false)
  /** The drawing that is refreshed now */
  const refreshed = shallowRef<symbol>()
  const wasOld = ref(false)
  let askedAt = -Infinity
  let changedAt = -Infinity
  // On the clock of FEWS: that of `performance` can stand still in sleep
  let requestedAt = 0
  let timer: ReturnType<typeof setTimeout> | undefined

  function onRequest() {
    const now = systemTimeAuthority.now().getTime()
    requestedAt = now
    const loadedAt = drawn.value?.loadedAt.getTime()
    wasOld.value = loadedAt !== undefined && now - loadedAt > OLD_MS
  }

  function ask() {
    asked.value = toValue(options.wanted)
    isUnanswered.value = asked.value !== undefined
    askedAt = performance.now()
    refreshed.value = undefined
    onRequest()
  }

  /** Undefined to wait for the answer, however long that takes */
  function getDelay(): number | undefined {
    const now = performance.now()
    if (!isUnanswered.value) return Math.max(askedAt + GAP_MS - now, 0)
    if (toValue(options.isTimeBusy)) return undefined
    return Math.max(changedAt + REST_MS - now, 0)
  }

  function update() {
    clearTimeout(timer)
    if (toValue(options.wanted) === asked.value) return
    if (toValue(options.isHidden) && asked.value !== undefined) return
    // The first one waits for the slider to go to one of the dates
    const delay = asked.value === undefined ? 0 : getDelay()
    if (delay !== undefined) timer = setTimeout(ask, delay)
  }

  // Nothing of another panel stays
  watch(
    () => toValue(options.panelId),
    () => {
      asked.value = undefined
      drawn.value = undefined
      failed.value = undefined
      isUnanswered.value = false
      refreshed.value = undefined
      update()
    },
  )
  watch(
    () => toValue(options.wanted),
    () => {
      changedAt = performance.now()
      update()
    },
    { immediate: true },
  )
  watch(() => toValue(options.isTimeBusy), update)
  onScopeDispose(() => clearTimeout(timer))

  function onLoad(src: string) {
    if (src !== asked.value) return
    drawn.value = { src, loadedAt: systemTimeAuthority.now() }
    failed.value = undefined
    isUnanswered.value = false
    update()
  }

  function onLoadError(src: string) {
    if (src !== asked.value) return
    failed.value = src
    isUnanswered.value = false
    update()
  }

  /** Loads what is drawn again; the drawing stays until the new one is there */
  async function refresh() {
    // Another drawing is on its way
    if (isUnanswered.value || !asked.value) return
    if (toValue(options.wanted) !== asked.value) return
    const refresh = Symbol('refresh')
    refreshed.value = refresh
    onRequest()
    await options.reload()
    if (refreshed.value === refresh) refreshed.value = undefined
  }

  function refreshAfter(ms: number) {
    const passed = systemTimeAuthority.now().getTime() - requestedAt
    // The clock of FEWS can also be set back
    if (passed >= 0 && passed < ms) return
    if (!toValue(options.isHidden)) void refresh()
  }

  /** For what makes the drawing important now, such as going back to now */
  const refreshSoon = () => refreshAfter(RECENT_MS)

  const spread = (displayCount++ % SPREAD_STEPS) * SPREAD_MS
  let spreadTimer: ReturnType<typeof setTimeout> | undefined
  /** For the regular refresh, each minute */
  function refreshRegularly() {
    clearTimeout(spreadTimer)
    spreadTimer = setTimeout(
      () =>
        refreshAfter(
          toValue(options.isLive) ? RECENT_MS : FIXED_TIME_REFRESH_MS,
        ),
      spread,
    )
  }
  onScopeDispose(() => clearTimeout(spreadTimer))

  watch(
    () => toValue(options.isHidden),
    (isHidden) => {
      if (isHidden) return
      if (toValue(options.wanted) === asked.value) refreshSoon()
      else update()
    },
  )

  return {
    asked,
    drawn,
    failed,
    /** The drawing is not the wanted one, which can still come */
    isLoading: computed(() => {
      const wanted = toValue(options.wanted)
      if (!toValue(options.panelId)) return false
      if (wanted === undefined) return true
      if (drawn.value?.src === wanted) return false
      return isUnanswered.value || failed.value !== wanted
    }),
    /** A request is under way, and what is drawn was loaded a while ago */
    isOld: computed(
      () => wasOld.value && (isUnanswered.value || !!refreshed.value),
    ),
    /** The time of what is drawn; undefined for the latest */
    drawnTime: computed(() => drawn.value && getDrawingTime(drawn.value.src)),
    onLoad,
    onLoadError,
    refresh,
    refreshSoon,
    refreshRegularly,
  }
}
