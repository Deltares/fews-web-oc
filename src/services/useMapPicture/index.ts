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
import type { VelocityField } from '@/lib/map/velocity'

/** Before the map says that it is loading */
const DELAY_MS = 500
/** While playing, when each picture loads for a moment */
const PLAYING_DELAY_MS = 2000

const DIMMED = 0.4

type Options = {
  [
    Key in keyof Omit<
      PictureState,
      'picture' | 'pictureTime' | 'failed' | 'isRefresh'
    >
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
  /** Can be another time than was asked for */
  const pictureTime = shallowRef<Date>()
  /** Those that the streamlines of the picture are drawn from */
  const velocities = shallowRef<VelocityField>()
  const failed = shallowRef<AnimatedRasterLayerOptions>()
  const isRefresh = ref(false)
  /** What the map still has is of another choice, until it has a new picture */
  const isHidden = ref(false)

  function setPicture(
    layer?: AnimatedRasterLayerOptions,
    time = layer?.time,
    field?: VelocityField,
  ) {
    picture.value = layer
    pictureTime.value = time
    velocities.value = field
  }

  function onDrawn(
    layer?: AnimatedRasterLayerOptions,
    time?: Date,
    field?: VelocityField,
  ) {
    drawn.value = layer
    failed.value = undefined
    if (!layer) return
    setPicture(layer, time, field)
    isHidden.value = false
  }

  function onRequest(isSamePicture: boolean) {
    isRefresh.value = isSamePicture
  }

  function onFailed(layer: AnimatedRasterLayerOptions) {
    failed.value = layer
    // A picture for another area or an earlier moment is still of this choice
    if (isEqual(layer, picture.value)) return
    setPicture()
    isHidden.value = true
  }

  watch(
    [
      () => toValue(options.requested)?.name,
      () => toValue(options.drawnAs),
      () => toValue(options.isLayerShown),
    ],
    () => {
      drawn.value = undefined
      failed.value = undefined
      setPicture()
      isHidden.value = false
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
      pictureTime: pictureTime.value,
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
    pictureTime,
    velocities,
    hasFailed: computed(() => failed.value !== undefined),
    status: computed(() => (options.isForReport ? undefined : status.value)),
    /** Nothing on the map is safer than a picture of something else */
    isHidden,
    opacity: computed(() => {
      if (isHidden.value) return 0
      const isAsAsked = !status.value || status.value.kind === 'otherTime'
      return isAsAsked || options.isForReport ? 1 : DIMMED
    }),
    onDrawn,
    onRequest,
    onFailed,
    /** For who has asked to try again: at once, also when it loads quickly */
    showNow: show,
  }
}
