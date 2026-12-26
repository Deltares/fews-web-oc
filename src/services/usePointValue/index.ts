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
  type PointQuery,
  type PointResult,
} from '@/lib/map/pointValue'
import { createTransformRequestFn } from '@/lib/requests/transformRequest'
import { configManager } from '@/services/application-config'

/** After a step of the slider, which often goes on to the next one */
const REST_MS = 250

export type PointState =
  /** The map does not have the picture that was asked for yet */
  | { status: 'waiting'; isBusy: boolean }
  | ((PointResult | { status: 'reading' | 'failed' }) & { query?: PointQuery })

interface Options {
  /**
   * The picture that was chosen, once the map has it: the value is of that
   * picture, not of one that is still to come
   */
  picture: MaybeRefOrGetter<AnimatedRasterLayerOptions | undefined>
  info: MaybeRefOrGetter<PictureInfo>
  /** While the time plays or is dragged nothing is asked */
  isBusy: MaybeRefOrGetter<boolean>
}

/**
 * A plain request gives the current run. For a task run FEWS says itself which
 * request that needs, as for the chart.
 */
async function fetchPoint(
  provider: PiWebserviceProvider,
  { taskRunId, ...filter }: PointQuery['filter'],
): Promise<TimeSeriesResponse> {
  if (!taskRunId) return provider.getTimeSeriesGrid(filter)
  const { results } = await provider.getTimeSeriesGridActions({
    ...filter,
    taskRunId,
  })
  const responses = await Promise.all(
    results
      .flatMap(({ requests }) => requests)
      .map(({ request }) => provider.getTimeSeriesWithRelativeUrl(request)),
  )
  return {
    version: '',
    timeSeries: responses.flatMap(({ timeSeries }) => timeSeries ?? []),
  }
}

/** The value of the map picture at one point, which the user picks */
export function usePointValue(options: Options) {
  const point = shallowRef<GridPoint>()
  const answer = shallowRef<{
    key: string
    result: PointResult | { status: 'failed' }
  }>()

  const asked = computed(() => {
    const picture = toValue(options.picture)
    if (!point.value || !picture) return undefined
    const query = getPointQuery(picture, point.value, toValue(options.info))
    // Another run has other values for the same time
    const run = toValue(options.info).runStart?.getTime()
    return { query, key: JSON.stringify([query?.filter, query?.kind, run]) }
  })

  const state = computed<PointState | undefined>(() => {
    if (!point.value) return undefined
    const isBusy = toValue(options.isBusy)
    if (!asked.value) return { status: 'waiting', isBusy }
    const { query, key } = asked.value
    if (!query) return { status: 'none' }
    if (answer.value?.key === key) return { ...answer.value.result, query }
    return isBusy ? { status: 'waiting', isBusy } : { status: 'reading', query }
  })

  let controller: AbortController | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  function cancel() {
    clearTimeout(timer)
    controller?.abort()
    controller = undefined
  }

  async function read(query: PointQuery, key: string) {
    const own = new AbortController()
    controller = own
    const { times } = toValue(options.info)
    const provider = new PiWebserviceProvider(
      configManager.get('VITE_FEWS_WEBSERVICES_URL'),
      { transformRequestFn: createTransformRequestFn({ controller: own }) },
    )
    let result: PointResult | { status: 'failed' }
    try {
      const response = await fetchPoint(provider, query.filter)
      result = readPointValue(response, query, times)
    } catch (error) {
      if (!own.signal.aborted) console.error(error)
      result = { status: 'failed' }
    }
    // An answer that is late never replaces a newer one
    if (own.signal.aborted) return
    answer.value = { key, result }
  }

  watch(
    [() => asked.value?.key, () => toValue(options.isBusy), point],
    ([key, isBusy, newPoint], [formerKey, , formerPoint]) => {
      if (key === formerKey && controller && !isBusy) return
      cancel()
      const query = asked.value?.query
      if (!key || !query || isBusy || answer.value?.key === key) return
      const delay = newPoint === formerPoint ? REST_MS : 0
      timer = setTimeout(() => void read(query, key), delay)
    },
  )
  onScopeDispose(cancel)

  function retry() {
    const { query, key } = asked.value ?? {}
    if (!query || !key) return
    cancel()
    answer.value = undefined
    void read(query, key)
  }

  return { point, state, retry }
}
