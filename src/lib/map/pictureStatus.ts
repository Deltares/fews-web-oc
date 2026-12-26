import type { Layer } from '@deltares/fews-wms-requests'
import { isEqual } from 'lodash-es'
import type { AnimatedRasterLayerOptions } from '@/components/wms/AnimatedRasterLayer.vue'
import { displayDateFormats } from '@/lib/date/formats'
import { formatDisplayDate } from '@/lib/date/formatDisplayDate'
import { toDisplayDateTime } from '@/lib/date/timeZone'

/** `failed` can come with an older layer, after a refresh */
export type LayerState = 'loading' | 'ready' | 'failed'

/** Why the map picture is not what the controls say */
export type PictureStatus =
  | { kind: 'layerLoading' | 'layerFailed' | 'noLayer' | 'noData' }
  /** Nothing nearer to the time that was asked for exists */
  | { kind: 'otherTime'; time: Date }
  | {
      kind: 'loading' | 'failed'
      time?: Date
      /** The time of the picture on the map, if it has another time */
      shownTime?: Date
      /** The picture on the map is for another choice, area or moment */
      isEarlier?: boolean
    }

export interface PictureState {
  layerState: LayerState
  capabilities?: Layer
  times?: Date[]
  /** Not at a node with only locations */
  expectsLayer: boolean
  isLayerShown: boolean
  requested?: AnimatedRasterLayerOptions
  /** What is on the map now, also while the next picture loads */
  picture?: AnimatedRasterLayerOptions
  pictureTime?: Date
  failed?: AnimatedRasterLayerOptions
  isLoading: boolean
  /** The same picture is loaded again, only to see whether it has changed */
  isRefresh: boolean
}

export function getPictureStatus(
  state: PictureState,
): PictureStatus | undefined {
  const { capabilities } = state
  // Without its capabilities the layer cannot be switched off
  if (!state.isLayerShown && capabilities) return undefined
  if (state.layerState === 'failed') {
    // After a refresh that failed there is still a picture, which comes first
    const status = capabilities && getStatusOfPicture(state)
    return status ?? { kind: 'layerFailed' }
  }
  if (state.layerState === 'loading') return { kind: 'layerLoading' }
  if (!capabilities) {
    return state.expectsLayer ? { kind: 'noLayer' } : undefined
  }
  if (capabilities.completelyMissing || !state.times?.length) {
    return { kind: 'noData' }
  }
  return getStatusOfPicture(state)
}

function getStatusOfPicture(state: PictureState): PictureStatus | undefined {
  const { requested, picture, pictureTime, failed } = state
  if (failed) {
    return {
      kind: 'failed',
      time: failed.time,
      isEarlier: picture !== undefined,
    }
  }
  if (!requested) return undefined
  const isRequested = isEqual(requested, picture)
  const isOtherTime =
    !!pictureTime && pictureTime.getTime() !== requested.time?.getTime()
  if (isRequested && (!state.isLoading || state.isRefresh)) {
    return isOtherTime ? { kind: 'otherTime', time: pictureTime } : undefined
  }
  return {
    kind: 'loading',
    time: requested.time,
    shownTime: isOtherTime ? pictureTime : undefined,
    isEarlier: !!picture && !isRequested && !isOtherTime,
  }
}

/** The times in one notation: as short as it can be without a doubt */
export function formatPictureTimes(time: Date, shownTime?: Date): string[] {
  const dates = shownTime ? [time, shownTime] : [time]
  const [first, second] = dates.map((date) => toDisplayDateTime(date))
  const hasSeconds = dates.some((date) => date.getTime() % 60_000 !== 0)
  let format: keyof typeof displayDateFormats = 'shortDateTime'
  if (second && first.hasSame(second, 'day')) {
    format = hasSeconds ? 'timeSeconds' : 'time'
  } else if (hasSeconds) {
    format = 'dateTimeSeconds'
  } else if (second && first.year !== second.year) {
    format = 'dateTime'
  }
  return dates.map((date) => formatDisplayDate(date, format))
}
