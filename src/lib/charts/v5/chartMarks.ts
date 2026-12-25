import type { ChartConfig } from '@/lib/charts/types/ChartConfig'
import type { ChartSeries } from '@/lib/charts/types/ChartSeries'
import type { Series } from '@/lib/timeseries/timeSeries'

export interface MarkSource {
  item: ChartSeries
  /** What the mark is drawn from: several for a band or an ensemble */
  resources: Series[]
}

const LAYER = '::layer:'

function getResources(id: string, resources: Record<string, Series>) {
  const resource = resources[id]
  if (resource) return [resource]
  return Object.values(resources).filter(
    (candidate) => candidate.ensemble?.requestKey === id,
  )
}

/** The series of a mark, or of a layer of stacked bars, of `toPlotConfig` */
export function findMarkSource(
  markId: string,
  config: ChartConfig,
  resources: Record<string, Series>,
): MarkSource | undefined {
  const layerStart = markId.lastIndexOf(LAYER)
  if (layerStart !== -1) {
    const layer = decodeURIComponent(markId.slice(layerStart + LAYER.length))
    const id = layer.slice(layer.indexOf(':') + 1)
    const item = config.series.find(
      (series) => series.type === 'bar' && series.id === id,
    )
    return (
      item && {
        item,
        resources: getResources(item.dataResources[0], resources),
      }
    )
  }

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
      }
    }
  }
  return undefined
}

export function getMarkUnit(source: MarkSource | undefined): string {
  return source?.item.unit || source?.resources[0]?.header.unit || ''
}
