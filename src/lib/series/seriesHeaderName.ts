import type { ChartSeries } from '@/lib/charts/types/ChartSeries'
import type { Series } from '@/lib/timeseries/timeSeries'

type SeriesItem = Pick<ChartSeries, 'dataResources'>
type Resources = Readonly<Record<string, Series>>

/** The loaded time series of a series of a chart; undefined until loaded */
function findResource(
  item: SeriesItem,
  resources: Resources | undefined,
): Series | undefined {
  if (!resources) return undefined
  const [key] = item.dataResources
  return (
    resources[key] ??
    Object.values(resources).find(
      (candidate) => candidate.ensemble?.requestKey === key,
    )
  )
}

/**
 * The name of a series for the user. A series without a legend text in its
 * configuration is called after its values: the name in the header of its
 * time series. The same rule as the chart has for its legend and tooltip.
 * Empty when there is neither.
 */
export function getSeriesName(
  item: Pick<ChartSeries, 'name' | 'dataResources'>,
  resources: Resources | undefined,
): string {
  const configured = item.name?.trim()
  if (configured) return configured
  return findResource(item, resources)?.header?.name?.trim() ?? ''
}

/**
 * What FEWS gives for a parameter without a unit: nothing, or the dash that
 * is written in a configuration for "no unit". Neither is shown.
 */
function cleanUnit(unit: string | undefined): string {
  const text = unit?.trim() ?? ''
  return text === '-' ? '' : text
}

/**
 * The unit of a series: the one of its configuration, else the one in the
 * header of its time series. Empty for a series without a unit, undefined
 * while that is not known yet because its time series is not loaded.
 */
export function findSeriesUnit(
  item: Pick<ChartSeries, 'unit' | 'dataResources'>,
  resources: Resources | undefined,
): string | undefined {
  const configured = cleanUnit(item.unit)
  if (configured) return configured
  const resource = findResource(item, resources)
  return resource ? cleanUnit(resource.header?.unit) : undefined
}

/** The unit of a series to show; empty when it has none or it is not known */
export function getSeriesUnit(
  item: Pick<ChartSeries, 'unit' | 'dataResources'>,
  resources: Resources | undefined,
): string {
  return findSeriesUnit(item, resources) ?? ''
}
