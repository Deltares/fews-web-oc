import { isEqual } from 'lodash-es'
import {
  computed,
  onScopeDispose,
  ref,
  shallowRef,
  toValue,
  watch,
  type MaybeRefOrGetter,
} from 'vue'
import type { AnimatedRasterLayerOptions } from '@/components/wms/AnimatedRasterLayer.vue'
import {
  getPictureStatus,
  type PictureState,
  type PictureStatus,
} from '@/lib/map/pictureStatus'

/** Before the map says that it is loading */
const DELAY_MS = 500
/** While playing, when each picture loads for a moment */
const PLAYING_DELAY_MS = 2000

const DIMMED = 0.4

type Options = {
  [
    Key in keyof Omit<PictureState, 'picture' | 'failed' | 'isRefresh'>
  ]: MaybeRefOrGetter<PictureState[Key]>
} & {
  /** The slider plays or is dragged */
  isTimeBusy: MaybeRefOrGetter<boolean>
  /** Changes when the layer is drawn in another way, which starts anew */
  drawnAs: MaybeRefOrGetter<unknown>
  /** A map to take a picture of never shows that it is loading */
  isForReport: boolean
}

/**
 * Keeps track of what is on the map, which is not always what was asked for:
 * the former picture stays while the next one loads.
 */
export function useMapPicture(options: Options) {
  /** Undefined while the next picture loads */
  const drawn = shallowRef<AnimatedRasterLayerOptions>()
  const picture = shallowRef<AnimatedRasterLayerOptions>()
  const failed = shallowRef<AnimatedRasterLayerOptions>()
  const isRefresh = ref(false)

  function onDrawn(layer?: AnimatedRasterLayerOptions) {
    drawn.value = layer
    failed.value = undefined
    if (layer) picture.value = layer
  }

  function onRequest(isSamePicture: boolean) {
    isRefresh.value = isSamePicture
  }

  function onFailed(layer: AnimatedRasterLayerOptions) {
    failed.value = layer
    // A picture for another area or an earlier moment is still of this choice
    if (!isEqual(layer, picture.value)) picture.value = undefined
  }

  watch(
    [
      () => toValue(options.requested)?.name,
      () => toValue(options.drawnAs),
      () => toValue(options.isLayerShown),
    ],
    () => {
      drawn.value = undefined
      picture.value = undefined
      failed.value = undefined
    },
    { flush: 'sync' },
  )

  const current = computed(() =>
    getPictureStatus({
      layerState: toValue(options.layerState),
      capabilities: toValue(options.capabilities),
      times: toValue(options.times),
      expectsLayer: toValue(options.expectsLayer),
      isLayerShown: toValue(options.isLayerShown),
      requested: toValue(options.requested),
      picture: picture.value,
      failed: failed.value,
      isLoading: toValue(options.isLoading) && !drawn.value,
      isRefresh: isRefresh.value,
    }),
  )

  const status = shallowRef<PictureStatus>()
  let timer: ReturnType<typeof setTimeout> | undefined
  function cancelTimer() {
    clearTimeout(timer)
    timer = undefined
  }
  function show() {
    cancelTimer()
    status.value = current.value
  }
  watch(
    current,
    (next) => {
      const isWaiting =
        next?.kind === 'loading' ||
        next?.kind === 'layerLoading' ||
        next?.kind === 'noLayer'
      if (!isWaiting || next.kind === status.value?.kind) return show()
      // The former failure is still true, unless it is of another layer
      if (next.kind !== 'loading') status.value = undefined
      if (timer) return
      const isBusy = toValue(options.isTimeBusy)
      timer = setTimeout(show, isBusy ? PLAYING_DELAY_MS : DELAY_MS)
    },
    { immediate: true },
  )
  // The time that was chosen stays
  watch(
    () => toValue(options.isTimeBusy),
    (isBusy) => {
      if (isBusy || !timer) return
      cancelTimer()
      timer = setTimeout(show, DELAY_MS)
    },
  )
  onScopeDispose(cancelTimer)

  return {
    drawn,
    picture,
    hasFailed: computed(() => failed.value !== undefined),
    status: computed(() => (options.isForReport ? undefined : status.value)),
    /** Nothing on the map is safer than a picture of something else */
    isHidden: computed(() => failed.value !== undefined && !picture.value),
    opacity: computed(() => {
      if (failed.value && !picture.value) return 0
      return status.value && !options.isForReport ? DIMMED : 1
    }),
    onDrawn,
    onRequest,
    onFailed,
    /** For who has asked to try again: at once, also when it loads quickly */
    showNow: show,
  }
}
