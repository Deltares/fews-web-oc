import { isEqual, omit } from 'lodash-es'
import type { LngLatBounds } from 'maplibre-gl'
import {
  computed,
  shallowRef,
  toValue,
  watch,
  type MaybeRefOrGetter,
} from 'vue'
import { useI18n } from 'vue-i18n'
import type { AnimatedRasterLayerOptions } from '@/components/wms/AnimatedRasterLayer.vue'
import { findUsefulBox } from '@/lib/map/extent'
import type { LayerState } from '@/lib/map/pictureStatus'
import { getPointText, type PointText } from '@/lib/map/pointText'
import type { GridPoint, PictureInfo, PointPeriod } from '@/lib/map/pointValue'
import { readVelocity, type VelocityField } from '@/lib/map/velocity'
import { usePointValue, type PointState } from '@/services/usePointValue'

export interface Streamlines {
  /** Those of the lines on the map */
  velocities?: VelocityField
  /** The picture that they are of, which can be a former one */
  shown?: AnimatedRasterLayerOptions
  /** What is chosen now */
  chosen?: AnimatedRasterLayerOptions
  /** The time plays or is dragged */
  isBusy: boolean
  /** The map asks for velocities, such as those of another area */
  isLoading: boolean
  hasFailed: boolean
  /** Wave crests, whose length the legend may not be of */
  isWaveCrest: boolean
  /** The labels of the colours name other values than the colours are at */
  isOtherScale: boolean
}

interface Options {
  nodeId: MaybeRefOrGetter<string | undefined>
  layerState: MaybeRefOrGetter<LayerState>
  isLayerShown: MaybeRefOrGetter<boolean>
  /** The layer has one value at a point, which the configuration allows */
  isReadable: MaybeRefOrGetter<boolean>
  hasNoData: MaybeRefOrGetter<boolean>
  layerBox: MaybeRefOrGetter<LngLatBounds | undefined>
  /** The chosen picture, once the map has it */
  picture: MaybeRefOrGetter<AnimatedRasterLayerOptions | undefined>
  info: MaybeRefOrGetter<PictureInfo>
  isBusy: MaybeRefOrGetter<boolean>
  /** Of the ensemble, when there is a choice */
  member: MaybeRefOrGetter<string | undefined>
  /** The unit of the colours */
  scaleUnit: MaybeRefOrGetter<string | undefined>
  /** Only while the layer is drawn with streamlines */
  streamlines?: MaybeRefOrGetter<Streamlines | undefined>
  /** The map shows the kept picture, which the value is not of */
  isOtherShown?: MaybeRefOrGetter<boolean>
}

/** The point that the user picked, for as long as the layer can be read there */
export function usePointReadout(options: Options) {
  const { t } = useI18n()
  const {
    point,
    state: valueState,
    retry,
  } = usePointValue({
    ...options,
    // Their values are in the picture: nothing to ask FEWS
    picture: () =>
      toValue(options.streamlines) ? undefined : toValue(options.picture),
  })
  /** For a click that was the start of a double click */
  const formerPoint = shallowRef<GridPoint>()

  function pick(next: GridPoint) {
    formerPoint.value = point.value
    point.value = next
  }

  const isOtherShown = computed(() => !!toValue(options.isOtherShown))
  const isLoading = computed(() => toValue(options.layerState) === 'loading')
  const canRead = computed(
    () =>
      !isLoading.value &&
      toValue(options.isLayerShown) &&
      toValue(options.isReadable),
  )

  // At a next layer the point stays when there is something to read, and at a
  // next node when the place is in its layer
  let isOtherNode = false
  watch(
    () => toValue(options.nodeId),
    () => (isOtherNode = true),
    { flush: 'sync' },
  )
  watch([isLoading, () => toValue(options.nodeId)], ([isLoading]) => {
    if (isLoading || !point.value) return
    // Asked again with Retry
    if (toValue(options.layerState) === 'failed') return
    const box = findUsefulBox([toValue(options.layerBox)])
    const isElsewhere = isOtherNode && box && !isInBox(box, point.value)
    if (isElsewhere || !toValue(options.isReadable)) point.value = undefined
  })
  // The layer of the next node is known when it has loaded
  watch(isLoading, (isLoading) => {
    if (!isLoading) isOtherNode = false
  })

  const state = computed<PointState | undefined>(() => {
    if (!point.value || !toValue(options.isLayerShown)) return undefined
    if (isLoading.value) return { status: 'waiting', isBusy: false }
    if (!toValue(options.isReadable)) return undefined
    if (toValue(options.hasNoData)) return { status: 'none' }
    const streamlines = toValue(options.streamlines)
    return streamlines ? readStreamlines(streamlines) : valueState.value
  })

  function readStreamlines(streamlines: Streamlines): PointState {
    const { velocities, hasFailed, isWaveCrest, isOtherScale } = streamlines
    const picture = toValue(options.picture) ?? getPlayedPicture(streamlines)
    // Another picture is on its way
    if (!picture) return { status: 'waiting', isBusy: false }
    if (!velocities) return { status: hasFailed ? 'noPicture' : 'none' }

    // The lines are of the time step, also while the map is of a period
    const kind = picture.aggregationLabel ? 'stepOnly' : 'step'
    const query = { kind, time: velocities.time } as const
    const reading = readVelocity(velocities, point.value!)
    if (reading.status === 'outOfView') {
      return readOutOfView(streamlines, query)
    }
    if (reading.status !== 'velocity') return { ...reading, query }

    const isOnScale = !isWaveCrest && !isOtherScale
    return {
      ...reading,
      query,
      unit: isOnScale ? toValue(options.scaleUnit) : undefined,
      isDirectionOnly: isWaveCrest,
      mark: isOnScale && kind === 'step' ? reading.speed : undefined,
    }
  }

  const text = computed<PointText | undefined>((former) => {
    if (!state.value || !point.value) return undefined
    const member = toValue(options.member)
    const next = getPointText(state.value, point.value, member, t)
    // Another point or time is read first. So this is newer data with the same
    // value, which is not told again
    const isSame = next.value && former?.value && next.main === former.main
    return isSame ? { ...next, spoken: former.spoken } : next
  })
  // The place stays, so that the legend keeps its size
  const shownText = computed<PointText | undefined>(() => {
    if (!text.value || !isOtherShown.value) return text.value
    const main = t('keptPicture.noValue')
    return { main, details: [], place: text.value.place, spoken: '' }
  })
  /** The next text is still to come */
  const isPending = computed(
    () =>
      !isOtherShown.value &&
      ['waiting', 'reading'].includes(state.value?.status ?? ''),
  )

  /** The value, when it is what the colours are of */
  const mark = computed(() => {
    if (isOtherShown.value) return undefined
    if (state.value?.status === 'velocity') return state.value.mark
    if (state.value?.status !== 'value') return undefined
    const { kind, unit, value } = state.value
    const scaleUnit = toValue(options.scaleUnit)
    const isOtherUnit = unit && scaleUnit && unit !== scaleUnit
    return kind === 'stepOnly' || isOtherUnit ? undefined : value
  })

  return {
    point,
    formerPoint,
    state: computed(() => (isOtherShown.value ? undefined : state.value)),
    text: shownText,
    isPending,
    mark,
    canRead,
    pick,
    retry,
  }
}

/** While the time plays, what the map still shows, with its own time */
function getPlayedPicture({
  isBusy,
  shown,
  chosen,
}: Streamlines): AnimatedRasterLayerOptions | undefined {
  return isBusy && isOtherTimeOnly(shown, chosen) ? shown : undefined
}

/** The picture of where the map is now may still come */
function readOutOfView(
  { isLoading, hasFailed }: Streamlines,
  query: PointPeriod,
): PointState {
  if (isLoading) return { status: 'waiting', isBusy: false }
  return { status: hasFailed ? 'noPicture' : 'outOfView', query }
}

/** Also the range of the colours changes nothing of the velocities */
function isOtherTimeOnly(
  shown?: AnimatedRasterLayerOptions,
  chosen?: AnimatedRasterLayerOptions,
): boolean {
  if (!shown || !chosen) return false
  const rest = (picture: AnimatedRasterLayerOptions) =>
    omit(picture, ['time', 'useLastValue', 'colorScaleRange', 'bbox'])
  return isEqual(rest(shown), rest(chosen))
}

function isInBox(box: LngLatBounds, { lng, lat }: GridPoint): boolean {
  // A box across the date line ends beyond 180
  return box.contains([lng, lat]) || box.contains([lng + 360, lat])
}
