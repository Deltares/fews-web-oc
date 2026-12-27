import {
  PiWebserviceProvider,
  type TimeSeriesResponse,
} from '@deltares/fews-pi-requests'
import {
  computed,
  onScopeDispose,
  shallowRef,
  toValue,
  watch,
  type MaybeRefOrGetter,
} from 'vue'
import type { AnimatedRasterLayerOptions } from '@/components/wms/AnimatedRasterLayer.vue'
import {
  getPointQuery,
  readPointValue,
  type GridPoint,
  type PictureInfo,
  type PointPeriod,
  type PointQuery,
  type PointResult,
} from '@/lib/map/pointValue'
import type { VelocityReading } from '@/lib/map/velocity'
import { createTransformRequestFn } from '@/lib/requests/transformRequest'
import { configManager } from '@/services/application-config'

/** After a step of the slider, which often goes on to the next one */
const REST_MS = 250

export type PointState =
  /** The map does not have the picture that was asked for yet */
  | { status: 'waiting'; isBusy: boolean }
  | ((PointResult | { status: 'reading' | 'failed' }) & { query?: PointPeriod })
  /** Of streamlines, from the velocities of their picture */
  | ((
      | (Extract<VelocityReading, { status: 'velocity' }> & {
          unit?: string
          /** Its length is not known to be the speed of the legend */
          isDirectionOnly: boolean
          /** Where it is on the colour scale */
          mark?: number
        })
      | { status: 'none' | 'outOfView' | 'noPicture' }
    ) & { query?: PointPeriod })

interface Options {
  /**
   * The picture that was chosen, once the map has it: the value is of that
   * picture, not of one that is still to come
   */
  picture: MaybeRefOrGetter<AnimatedRasterLayerOptions | undefined>
  info: MaybeRefOrGetter<PictureInfo>
  /** While the time plays or is dragged nothing is asked */
  isBusy: MaybeRefOrGetter<boolean>
  /** The unit of the colours */
  scaleUnit?: MaybeRefOrGetter<string | undefined>
}

/**
 * A plain request gives the current run. For a task run FEWS says itself which
 * request that needs, as for the chart.
 */
async function fetchPoint(
  provider: PiWebserviceProvider,
  { taskRunId, ...filter }: PointQuery['filter'],
): Promise<TimeSeriesResponse[]> {
  if (!taskRunId) return [await provider.getTimeSeriesGrid(filter)]
  const { results } = await provider.getTimeSeriesGridActions({
    ...filter,
    taskRunId,
    // Else the requests can be for XML
    documentFormat: 'PI_JSON',
  })
  return Promise.all(
    results
      .flatMap(({ requests }) => requests)
      .map(({ request }) => provider.getTimeSeriesWithRelativeUrl(request)),
  )
}

/** The value of the map picture at one point, which the user picks */
export function usePointValue(options: Options) {
  const point = shallowRef<GridPoint>()
  const answer = shallowRef<{
    key: string
    subject: string
    query: PointQuery
    /** Undefined when the request failed */
    responses?: TimeSeriesResponse[]
  }>()

  const asked = computed(() => {
    const picture = toValue(options.picture)
    if (!point.value || !picture) return undefined
    const query = getPointQuery(picture, point.value, toValue(options.info))
    // Newer data can have other values for the same time
    const { runStart, dataVersion } = toValue(options.info)
    const { aggregationLabel } = picture
    // With all that is in the subject, or a new subject would not be read
    const key = [
      query?.filter,
      query?.kind,
      aggregationLabel,
      runStart,
      dataVersion,
    ]
    // The same without the data: a sum from the run starts later in a newer one
    const subject = [
      { ...query?.filter, startTime: undefined },
      aggregationLabel,
    ]
    return {
      query,
      key: JSON.stringify(key),
      subject: JSON.stringify(subject),
    }
  })

  const state = computed<PointState | undefined>(() => {
    if (!point.value) return undefined
    const isBusy = toValue(options.isBusy)
    if (!asked.value) return { status: 'waiting', isBusy }
    const { query, subject } = asked.value
    if (!query) return { status: 'none' }
    // Of older data it stays until the answer of the newer data is there
    if (answer.value?.subject === subject) {
      const { responses, query } = answer.value
      // Which series it is can depend on the colours, which may come later
      const result = responses
        ? readPointValue(responses, query, toValue(options.scaleUnit))
        : { status: 'failed' as const }
      return { ...result, query }
    }
    return isBusy ? { status: 'waiting', isBusy } : { status: 'reading', query }
  })

  let controller: AbortController | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  function cancel() {
    clearTimeout(timer)
    controller?.abort()
    controller = undefined
  }

  async function read(query: PointQuery, key: string, subject: string) {
    const own = new AbortController()
    controller = own
    const provider = new PiWebserviceProvider(
      configManager.get('VITE_FEWS_WEBSERVICES_URL'),
      { transformRequestFn: createTransformRequestFn({ controller: own }) },
    )
    let responses: TimeSeriesResponse[] | undefined
    try {
      responses = await fetchPoint(provider, query.filter)
    } catch (error) {
      if (!own.signal.aborted) console.error(error)
    }
    // An answer that is late never replaces a newer one
    if (own.signal.aborted) return
    answer.value = { key, subject, query, responses }
  }

  watch(
    [() => asked.value?.key, () => toValue(options.isBusy), point],
    ([key, isBusy, newPoint], [formerKey, , formerPoint]) => {
      if (key === formerKey && controller && !isBusy) return
      cancel()
      const { query, subject } = asked.value ?? {}
      if (!key || !query || !subject || isBusy || answer.value?.key === key)
        return
      const delay = newPoint === formerPoint ? REST_MS : 0
      timer = setTimeout(() => void read(query, key, subject), delay)
    },
  )
  onScopeDispose(cancel)

  function retry() {
    const { query, key, subject } = asked.value ?? {}
    if (!query || !key || !subject) return
    cancel()
    answer.value = undefined
    void read(query, key, subject)
  }

  return { point, state, retry }
}
