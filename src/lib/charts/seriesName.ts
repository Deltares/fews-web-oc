import type { ChartSeries } from '@/lib/charts/types/ChartSeries'
import type { Series } from '@/lib/timeseries/timeSeries'

/**
 * A series without a name in the legend is called after its values, as it has
 * to be told apart. Series that are left out of the legend stay as they are.
 */
export function withSeriesName(
  item: ChartSeries,
  resources: Record<string, Series>,
): ChartSeries {
  if (item.visibleInLegend === false || item.name.trim()) return item

  const [key] = item.dataResources
  const resource =
    resources[key] ??
    Object.values(resources).find(
      (candidate) => candidate.ensemble?.requestKey === key,
    )
  const name = resource?.header.name
  return name ? { ...item, name } : item
}
