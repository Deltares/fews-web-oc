import type { ChartConfig } from '@/lib/charts/types/ChartConfig'
import type { ChartSeries } from '@/lib/charts/types/ChartSeries'
import { findSeriesUnit } from '@/lib/series/seriesHeaderName'
import type { Series } from '@/lib/timeseries/timeSeries'

export interface MarkSource {
  item: ChartSeries
  /** What the mark is drawn from: several for a band or an ensemble */
  resources: Series[]
  /** A line or points, for which the plot says what is at the selected time */
  isLine: boolean
}

/** The series of a request: several for an ensemble */
export function getResources(id: string, resources: Record<string, Series>) {
  const resource = resources[id]
  if (resource) return [resource]
  return Object.values(resources).filter(
    (candidate) => candidate.ensemble?.requestKey === id,
  )
}

/** The series of a mark of `toPlotConfig`, with the id "index:id[:n]" */
export function findMarkSource(
  markId: string,
  config: ChartConfig,
  resources: Record<string, Series>,
): MarkSource | undefined {
  for (const [index, item] of config.series.entries()) {
    const prefix = `${index}:${item.id}`
    const ids =
      markId === prefix
        ? item.dataResources
        : item.dataResources.filter(
            (_, position) => markId === `${prefix}:${position}`,
          )
    if (ids.length > 0) {
      return {
        item,
        resources: ids.flatMap((id) => getResources(id, resources)),
        // Only those have a mark for each of their resources
        isLine: markId !== prefix,
      }
    }
  }
  return undefined
}

/** The unit of a mark, by the same rule as in the table */
export function getMarkUnit(source: MarkSource | undefined): string {
  return findMarkUnit(source) ?? ''
}

/** Undefined as long as it is not known, because no series is loaded */
export function findMarkUnit(
  source: MarkSource | undefined,
): string | undefined {
  return source && findSeriesUnit(source.item, () => source.resources[0])
}
