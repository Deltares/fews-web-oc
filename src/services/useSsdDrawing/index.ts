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

interface Options {
  panelId: MaybeRefOrGetter<string>
  /** The address of the drawing to show; undefined while that is not known */
  wanted: MaybeRefOrGetter<string | undefined>
  /** The time plays or is dragged */
  isTimeBusy: MaybeRefOrGetter<boolean>
  /** Nobody can see the drawing */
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
  let askedAt = -Infinity
  let changedAt = -Infinity
  let isBehind = false
  let timer: ReturnType<typeof setTimeout> | undefined

  function ask() {
    asked.value = toValue(options.wanted)
    isUnanswered.value = asked.value !== undefined
    askedAt = performance.now()
    isBehind = false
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
    askedAt = performance.now()
    isBehind = false
    await options.reload()
  }

  /** For what comes by itself, such as the regular refresh */
  function refreshWhenNeeded() {
    if (performance.now() - askedAt < RECENT_MS) return
    if (toValue(options.isHidden)) isBehind = true
    else void refresh()
  }
  watch(
    () => toValue(options.isHidden),
    (isHidden) => {
      if (!isHidden && isBehind) refreshWhenNeeded()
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
    /** The time of what is drawn; undefined for the latest */
    drawnTime: computed(() => drawn.value && getDrawingTime(drawn.value.src)),
    onLoad,
    onLoadError,
    refresh,
    refreshWhenNeeded,
  }
}
