import type { TimeSeriesParameter } from '@deltares/fews-pi-requests'
import type { ChartConfig } from '@/lib/charts/types/ChartConfig'
import type { ChartSeries } from '@/lib/charts/types/ChartSeries'
import type { SeriesLoadStatus } from '@/lib/timeseries/loadStatus'
import type { Series } from '@/lib/timeseries/timeSeries'
import { getResources } from './chartMarks'
import { getTimeStep } from './levelReport'
import type { Crossing } from '@/lib/thresholds/model'
import { compareCrossings } from '@/lib/thresholds/overview'

/** Why the peak is not in the chart */
export type PeakPlace = 'before' | 'after' | 'noValue'

/** A crossing with a highest value and its time */
export interface OverviewPeak extends Crossing {
  id: string
  value: number
  /** In milliseconds */
  time: number
}

export interface MissingPeak {
  peak: OverviewPeak
  place: PeakPlace
}

/**
 * The highest values of the crossings in the order of the overview, each once
 * with its highest level. Severity 0 is no crossing. `levelOrder` holds the
 * level ids as FEWS lists them.
 */
export function getOverviewPeaks(
  crossings: readonly Crossing[],
  now: number,
  levelOrder?: readonly string[],
): OverviewPeak[] {
  const peaks = new Map<string, OverviewPeak>()
  const sorted = [...crossings].sort(compareCrossings(now, levelOrder))
  for (const crossing of sorted) {
    const { locationId, parameterId, severity, maxValue } = crossing
    const time = Date.parse(crossing.maxValueTime ?? '')
    if (severity <= 0 || maxValue === undefined || Number.isNaN(time)) continue
    const value = Number(maxValue)
    const id = JSON.stringify([locationId, parameterId, value, time])
    if (!peaks.has(id)) peaks.set(id, { ...crossing, id, value, time })
  }
  return [...peaks.values()]
}

/**
 * The parameter of an id. The overview can have the short name in place of the
 * id that the time series have; undefined when that is not of one parameter.
 */
export function findParameter(
  id: string | undefined,
  parameters: readonly TimeSeriesParameter[],
): TimeSeriesParameter | undefined {
  const byId = parameters.find((parameter) => parameter.id === id)
  if (byId) return byId
  const [found, ...others] = parameters.filter(
    ({ shortName }) => !!id && shortName === id,
  )
  return others.length === 0 ? found : undefined
}

const isDrawn = ({ visibleInPlot, type }: ChartSeries) =>
  visibleInPlot !== false && type !== 'dummy'

/** What is loaded of the drawn series of a location */
function getSeriesOfLocation(
  { series }: ChartConfig,
  resources: Record<string, Series>,
  locationId: string,
) {
  return series.filter(isDrawn).flatMap((item) =>
    item.dataResources.flatMap((key) => {
      const loaded = getResources(key, resources)
      const id = item.locationId ?? loaded[0]?.header.locationId
      return id === locationId ? loaded : []
    }),
  )
}

/**
 * The charts for a peak: those with series of its parameter at its location.
 * Without any, those with another parameter of the same group, e.g. a simulated
 * water level for a forecast one, as that is where the user looks for it.
 */
export function findPeakCharts(
  peak: OverviewPeak,
  charts: readonly ChartConfig[],
  resources: Record<string, Series>,
  parameters: readonly TimeSeriesParameter[],
): { charts: ChartConfig[]; hasParameter: boolean } {
  const wanted = findParameter(peak.parameterId, parameters)
  const chartsWith = (test: (id: string | undefined) => boolean) =>
    charts.filter((chart) =>
      getSeriesOfLocation(chart, resources, peak.locationId).some(
        ({ header }) => test(header.parameter),
      ),
    )

  const own = chartsWith(
    (id) =>
      id === peak.parameterId ||
      (!!wanted && findParameter(id, parameters)?.id === wanted.id),
  )
  if (own.length > 0) return { charts: own, hasParameter: true }
  const group = wanted?.parameterGroup
  const similar = group
    ? chartsWith(
        (id) => findParameter(id, parameters)?.parameterGroup === group,
      )
    : []
  return { charts: similar, hasParameter: false }
}

const MIN_DECIMALS = 2

const countDecimals = (value: number) =>
  `${value}`.split('e')[0].split('.')[1]?.length ?? 0

/** Equal, apart from the rounding of the one with the fewest decimals */
export function isSamePeakValue(a: number, b: number): boolean {
  const decimals = Math.max(
    MIN_DECIMALS,
    Math.min(countDecimals(a), countDecimals(b)),
  )
  // A little more, as 0.005 has no exact number
  return Math.abs(a - b) <= 0.5 * 10 ** -decimals * (1 + 1e-6)
}

/** Whether a value is there at any time, also an unreliable or hidden one */
function hasValue(series: Series, value: number): boolean {
  return !!series.data?.some(
    ({ y }) => y !== null && Number.isFinite(y) && isSamePeakValue(y, value),
  )
}

/**
 * Whether the values can be all that FEWS has. It leaves values out for a long
 * period, which shows as steps that are longer than the time step.
 */
function hasEachTimeStep(series: Series): boolean {
  const step = getTimeStep(series)
  if (!step) return false
  const times = (series.data ?? []).map(({ x }) => Number(x))
  return times.every((time, i) => i === 0 || time - times[i - 1] <= step)
}

/**
 * Whether the chart can have another value than the overview for the same peak:
 * only the chart gets the datum and the display units of the user.
 */
export function isConverted(
  parameter: TimeSeriesParameter | undefined,
  { convertDatum, useDisplayUnits }: ConversionSettings,
): boolean {
  if (convertDatum && `${parameter?.usesDatum ?? true}` === 'true') return true
  const { displayUnit, unit } = parameter ?? {}
  return useDisplayUnits && !!displayUnit && displayUnit !== unit
}

export interface ConversionSettings {
  convertDatum: boolean
  useDisplayUnits: boolean
}

export interface PeakPlaceOptions {
  charts: readonly ChartConfig[]
  resources: Record<string, Series>
  /** The period of the charts, also while they are zoomed */
  period: [Date, Date]
  /** The range that the user zoomed or moved to */
  visible?: [Date, Date]
  status: SeriesLoadStatus
  /** The chart can have another datum or unit than the peak */
  isConverted?: boolean
}

const isWithin = (time: number, [start, end]: [Date, Date]) =>
  time >= start.getTime() && time <= end.getTime()

/**
 * Where the peak is, or undefined when these charts have it. `unknown` as long
 * as not all values around the peak are loaded: nothing can be said then. Also
 * undefined when the chart cannot tell, as it leaves values out or converts
 * them.
 */
export function getPeakPlace(
  peak: OverviewPeak,
  {
    charts,
    resources,
    period,
    visible,
    status,
    isConverted = false,
  }: PeakPlaceOptions,
): PeakPlace | 'unknown' | undefined {
  const isShown = !!visible && isWithin(peak.time, visible)
  if (!isShown && !isWithin(peak.time, period)) {
    return peak.time < period[0].getTime() ? 'before' : 'after'
  }
  const keys = charts.flatMap(({ series }) =>
    series.filter(isDrawn).flatMap(({ dataResources }) => dataResources),
  )
  if (isConverted) return undefined
  const loaded = keys.flatMap((key) => getResources(key, resources))
  if (loaded.some((series) => hasValue(series, peak.value))) return undefined
  const isLoaded =
    isWithin(peak.time, status.period ?? period) &&
    keys.every(
      (key) =>
        status.keys.includes(key) &&
        !status.pendingKeys.includes(key) &&
        !status.failedKeys.includes(key),
    )
  if (!isLoaded) return 'unknown'
  return loaded.every(hasEachTimeStep) ? 'noValue' : undefined
}
