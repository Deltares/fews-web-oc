import { isReliableData } from '@/lib/charts/dataFromResources'
import type { ChartConfig } from '@/lib/charts/types/ChartConfig'
import type { SeriesLoadStatus } from '@/lib/timeseries/loadStatus'
import type { Series } from '@/lib/timeseries/timeSeries'

export type ChartState = 'ok' | 'loading' | 'failed' | 'noValues' | 'unreliable'

export interface ChartStateResult {
  state: ChartState
  /** The requests of this chart that could not be loaded */
  failedKeys: string[]
}

/** The request keys of the series that the chart draws */
function getChartRequestKeys(config: ChartConfig): string[] {
  return config.series
    .filter((item) => item.visibleInPlot !== false && item.type !== 'dummy')
    .flatMap((item) => item.dataResources)
}

/** A request can give several series: ensemble members and grid points */
function getValues(series: Record<string, Series>, key: string) {
  return Object.entries(series)
    .filter(
      ([id, resource]) =>
        id === key ||
        id.startsWith(`${key}[`) ||
        resource.ensemble?.requestKey === key,
    )
    .flatMap(([, resource]) => resource.data ?? [])
    .filter((event) => event.y !== null && Number.isFinite(event.y))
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
  /** The state until now */
  previous?: ChartState
}

/**
 * What one chart has to show. A chart does not get or lose a message because
 * of a zoom, or while its series are refreshed.
 */
export function getChartState(
  config: ChartConfig,
  series: Record<string, Series>,
  status: SeriesLoadStatus,
  { zoomed, previous }: ChartStateOptions,
): ChartStateResult {
  const keys = [...new Set(getChartRequestKeys(config))].filter((key) =>
    status.keys.includes(key),
  )
  const failedKeys = keys.filter((key) => status.failedKeys.includes(key))
  const result = (state: ChartState) => ({ state, failedKeys })

  const values = keys.flatMap((key) => getValues(series, key))
  if (keys.length === 0 || values.some(isReliableData)) return result('ok')

  if (keys.some((key) => status.pendingKeys.includes(key))) {
    return result(zoomed && isEmptyState(previous) ? previous : 'loading')
  }
  if (failedKeys.length > 0) return result('failed')
  if (zoomed && !isEmptyState(previous)) return result('ok')
  if (status.refreshing && previous === 'ok') return result('ok')
  return result(values.length > 0 ? 'unreliable' : 'noValues')
}
