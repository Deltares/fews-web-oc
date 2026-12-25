import type { ChartConfig } from '@/lib/charts/types/ChartConfig'
import type { SeriesLoadStatus } from '@/lib/timeseries/loadStatus'
import type { Series } from '@/lib/timeseries/timeSeries'

export type ChartState = 'ok' | 'loading' | 'failed' | 'noValues'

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
function hasValues(series: Record<string, Series>, key: string): boolean {
  return Object.entries(series).some(
    ([id, resource]) =>
      (id === key ||
        id.startsWith(`${key}[`) ||
        resource.ensemble?.requestKey === key) &&
      !!resource.data?.some(
        (event) => event.y !== null && Number.isFinite(event.y),
      ),
  )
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

  if (keys.length === 0 || keys.some((key) => hasValues(series, key))) {
    return result('ok')
  }
  if (failedKeys.length > 0) return result('failed')
  if (keys.some((key) => status.pendingKeys.includes(key))) {
    return result('loading')
  }
  if (zoomed && previous !== 'noValues') return result('ok')
  if (status.refreshing && previous === 'ok') return result('ok')
  return result('noValues')
}
