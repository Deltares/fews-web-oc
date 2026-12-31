import type { LegendEntry } from '@deltares/fews-web-oc-charts'
import type { ChartConfig } from '@/lib/charts/types/ChartConfig'
import type { ChartSeries } from '@/lib/charts/types/ChartSeries'
import type { Series } from '@/lib/timeseries/timeSeries'
import { getChartLegend, type ChartLegendModel } from './legend'
import { getLabel } from './toPlotConfig'
import { getYScaleId, getYScales } from './yScales'

/**
 * The legend that a chart will have once its series are loaded, as far as the
 * configuration tells: to keep its room until then. Series of one name are one
 * entry, as in the legend of the plot.
 */
export function getExpectedLegend(
  config: ChartConfig,
  forecastLegend?: string,
): ChartLegendModel {
  const entries = new Map<string, LegendEntry[]>()
  const units = new Map<string, string>()
  const yScales = getYScales(config.yAxis)
  for (const [index, item] of config.series.entries()) {
    const label = getLabel(item)
    if (
      item.visibleInLegend === false ||
      item.visibleInPlot === false ||
      item.type === 'dummy' ||
      item.dataResources.length === 0 ||
      !label.trim()
    ) {
      continue
    }
    const id = `${index}:${item.id}`
    // The unit can come with the values. Until then, series on different axes
    // are taken to have different units, so they do not share a title.
    const axis = yScales.length > 1 ? getYScaleId(item, yScales) : ''
    units.set(id, item.unit || axis)
    entries.set(label, [...(entries.get(label) ?? []), createEntry(id, label)])
  }
  return getChartLegend(
    [...entries].map(([label, children]) =>
      children.length === 1
        ? children[0]
        : { ...createEntry(children[0].id, label), children },
    ),
    (markId) => units.get(markId) ?? '',
    forecastLegend,
  )
}

/** An answer can have several series: of the members or places in a grid */
export function hasSeries(
  { type, dataResources }: ChartSeries,
  series: Record<string, Series>,
): boolean {
  const ids = Object.keys(series)
  const isThere = (key: string) =>
    key in series || ids.some((id) => id.startsWith(`${key}[`))
  // The plot draws an area between two series only with both
  return type === 'area'
    ? dataResources.every(isThere)
    : dataResources.some(isThere)
}

const createEntry = (id: string, label: string): LegendEntry => ({
  id,
  markId: id,
  label,
  symbol: { type: 'line', stroke: 'currentColor', strokeWidth: 1 },
  visibility: 'visible',
  disabled: false,
  children: [],
})
