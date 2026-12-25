import type { ChartSeries } from '@/lib/charts/types/ChartSeries'
import type { Series } from '@/lib/timeseries/timeSeries'

type SeriesItem = Pick<ChartSeries, 'dataResources'>
type Resources = Readonly<Record<string, Series>>

/** Gives the loaded time series of a series of a chart; see {@link createSeriesLookup} */
export type SeriesLookup = (item: SeriesItem) => Series | undefined

/**
 * A lookup of the loaded time series of the series of a chart: by the key
 * of its request, or for a member of an ensemble by the request it came
 * with. Make it once for many series: without it every series that is not
 * loaded yet is searched for in all that are.
 */
export function createSeriesLookup(
  resources: Resources | undefined,
): SeriesLookup {
  if (!resources) return () => undefined
  const byRequest = new Map<string, Series>()
  for (const resource of Object.values(resources)) {
    const key = resource.ensemble?.requestKey
    if (key !== undefined && !byRequest.has(key)) byRequest.set(key, resource)
  }
  return (item) => {
    const [key] = item.dataResources
    return resources[key] ?? byRequest.get(key)
  }
}

/** The loaded time series, or a lookup of them made once for many series */
export type SeriesSource = Resources | SeriesLookup | undefined

/** The loaded time series of a series of a chart; undefined until loaded */
function findResource(
  item: SeriesItem,
  resources: SeriesSource,
): Series | undefined {
  const lookup =
    typeof resources === 'function' ? resources : createSeriesLookup(resources)
  return lookup(item)
}

/**
 * The name of a series for the user. A series without a legend text in its
 * configuration is called after its values: the name in the header of its
 * time series. The same rule as the chart has for its legend and tooltip.
 * Empty when there is neither.
 */
export function getSeriesName(
  item: Pick<ChartSeries, 'name' | 'dataResources'>,
  resources: SeriesSource,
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
 * header of its time series. For an area between two series that is the first
 * one that is loaded. Empty for a series without a unit, undefined while that
 * is not known yet because no time series is loaded.
 */
export function findSeriesUnit(
  item: Pick<ChartSeries, 'unit' | 'dataResources'>,
  resources: SeriesSource,
): string | undefined {
  const configured = cleanUnit(item.unit)
  if (configured) return configured
  for (const key of item.dataResources) {
    const resource = findResource({ dataResources: [key] }, resources)
    if (resource) return cleanUnit(resource.header?.unit)
  }
  return undefined
}

/** The unit of a series to show; empty when it has none or it is not known */
export function getSeriesUnit(
  item: Pick<ChartSeries, 'unit' | 'dataResources'>,
  resources: SeriesSource,
): string {
  return findSeriesUnit(item, resources) ?? ''
}
