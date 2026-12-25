import { isReliableData } from '@/lib/charts/dataFromResources'
import type { ChartConfig } from '@/lib/charts/types/ChartConfig'
import type { SeriesLoadStatus } from '@/lib/timeseries/loadStatus'
import type { Series } from '@/lib/timeseries/timeSeries'

export type ChartState = 'ok' | 'loading' | 'failed' | 'noValues' | 'unreliable'

export interface ChartStateResult {
  state: ChartState
  /** The requests of this chart that could not be loaded */
  failedKeys: string[]
  /** The state is still that of the previous period, while the new one loads */
  isPrevious?: boolean
  /** Which series the state is about */
  data: string
}

/** The request keys of the series that the chart draws */
function getChartRequestKeys(config: ChartConfig): string[] {
  return config.series
    .filter((item) => item.visibleInPlot !== false && item.type !== 'dummy')
    .flatMap((item) => item.dataResources)
}

type Values = 'reliable' | 'unreliable' | 'none'

/**
 * What the series of a request have in a period. It stops at the first reliable
 * value, as there can be many. A request can give several series: ensemble
 * members and grid points.
 */
function findValues(
  series: Record<string, Series>,
  key: string,
  period?: [Date, Date],
): Values {
  let found: Values = 'none'
  for (const [id, resource] of Object.entries(series)) {
    const isOfKey =
      id === key ||
      id.startsWith(`${key}[`) ||
      resource.ensemble?.requestKey === key
    if (!isOfKey) continue
    for (const event of resource.data ?? []) {
      if (event.y === null || !Number.isFinite(event.y)) continue
      if (period && !isInPeriod(event.x, period)) continue
      if (isReliableData(event)) return 'reliable'
      found = 'unreliable'
    }
  }
  return found
}

/** The best of what the requests of a chart have */
function findChartValues(
  series: Record<string, Series>,
  keys: string[],
  getPeriod: (key: string) => [Date, Date] | undefined,
): Values {
  let found: Values = 'none'
  for (const key of keys) {
    const values = findValues(series, key, getPeriod(key))
    if (values === 'reliable') return values
    if (values === 'unreliable') found = values
  }
  return found
}

function isInPeriod(x: Date | number | null, [start, end]: [Date, Date]) {
  return x !== null && Number(x) >= Number(start) && Number(x) <= Number(end)
}

/** Whether there is nothing to draw, although loading succeeded */
export function isEmptyState(
  state: ChartState | undefined,
): state is 'noValues' | 'unreliable' {
  return state === 'noValues' || state === 'unreliable'
}

export interface ChartStateOptions {
  /** The user zoomed or panned, so the series only cover that range */
  zoomed: boolean
  /** The result until now */
  previous?: ChartStateResult
  /**
   * The visible time period. A series that is not loaded for it only counts
   * with values within it.
   */
  period?: [Date, Date]
}

/**
 * What one chart has to show. A chart does not get or lose a message because
 * of a zoom, or while its series are refreshed.
 */
export function getChartState(
  config: ChartConfig,
  series: Record<string, Series>,
  status: SeriesLoadStatus,
  { zoomed, previous, period }: ChartStateOptions,
): ChartStateResult {
  const keys = [...new Set(getChartRequestKeys(config))].filter((key) =>
    status.keys.includes(key),
  )
  const data = JSON.stringify(keys.map((key) => status.dataKeys[key]))
  // What was known about these series
  const earlier = previous?.data === data ? previous : undefined
  // A failure stays known while the same series load again
  const failedKeys = keys.filter(
    (key) =>
      status.failedKeys.includes(key) ||
      (status.pendingKeys.includes(key) && earlier?.failedKeys.includes(key)),
  )
  const result = (state: ChartState, isPrevious?: boolean) => ({
    state,
    failedKeys,
    data,
    ...(isPrevious ? { isPrevious } : {}),
  })
  if (keys.length === 0) return result('ok')

  // Series that are not loaded for the period only count with values in it
  const values = findChartValues(series, keys, (key) =>
    status.pendingKeys.includes(key) || failedKeys.includes(key)
      ? period
      : undefined,
  )
  if (values === 'reliable') return result('ok')

  const pending = keys.filter((key) => status.pendingKeys.includes(key))
  if (pending.length > 0) {
    // A message stays until the answer for the new period is there
    const message = earlier?.state
    return message === 'failed' || isEmptyState(message)
      ? result(message, true)
      : result('loading')
  }
  if (failedKeys.length > 0) return result('failed')
  if (zoomed && !isEmptyState(previous?.state)) return result('ok')
  if (status.refreshing && previous?.state === 'ok') return result('ok')
  return result(values === 'unreliable' ? 'unreliable' : 'noValues')
}
