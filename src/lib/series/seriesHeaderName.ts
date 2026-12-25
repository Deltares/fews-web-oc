import type { ChartSeries } from '@/lib/charts/types/ChartSeries'
import type { Series } from '@/lib/timeseries/timeSeries'

/**
 * The name of a series for the user. A series without a legend text in its
 * configuration is called after its values: the name in the header of its
 * time series. The same rule as the chart has for its legend and tooltip.
 * Empty when there is neither.
 */
export function getSeriesName(
  item: Pick<ChartSeries, 'name' | 'dataResources'>,
  resources: Readonly<Record<string, Series>> | undefined,
): string {
  const configured = item.name?.trim()
  if (configured || !resources) return configured ?? ''

  const [key] = item.dataResources
  const resource =
    resources[key] ??
    Object.values(resources).find(
      (candidate) => candidate.ensemble?.requestKey === key,
    )
  return resource?.header?.name?.trim() ?? ''
}
