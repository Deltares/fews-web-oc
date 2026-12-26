import type { ChartConfig } from '@/lib/charts/types/ChartConfig'
import type { ChartSeries } from '@/lib/charts/types/ChartSeries'
import {
  createSeriesLookup,
  getSeriesName,
} from '@/lib/series/seriesHeaderName'
import type { Series } from '@/lib/timeseries/timeSeries'
import { getResources, toMarkId } from './chartMarks'
import type { LegendItem } from './legend'
import { scanLevel, type LevelScan } from './levelPassages'
import type { LegendLevel, ThresholdLevel } from './thresholds'

/** Whether the values of a request are those of the period that is asked */
export type LoadState = 'loaded' | 'loading' | 'failed'

export interface SeriesAbove extends LevelScan {
  id: string
  name: string
  /** It is above since the period starts, not only since its own first value */
  isFromPeriodStart: boolean
  /** Above until the period ends, not only until its own last value */
  isUntilPeriodEnd: boolean
}

/** Why a series is not compared with a level, although the chart has it */
export type LeftOut =
  | 'ensemble'
  | 'area'
  | 'hidden'
  | 'loading'
  | 'failed'
  | 'noValues'
  /** The level is not one of the series */
  | 'otherLevels'

export interface LevelPassages {
  id: string
  name: string
  /** With the unit */
  value: string
  /** By the time that they come above, the first one first */
  above: SeriesAbove[]
  /** The number of series with all values below */
  below: number
  /** The number of those not above, of which a value is equal to the level */
  notAbove: number
  /** Some of the series that are not above have gaps in their values */
  hasGaps: boolean
  leftOut: Partial<Record<LeftOut, number>>
}

export interface LevelReport {
  /** The period of the values, when it is known */
  period?: [Date, Date]
  levels: LevelPassages[]
  /**
   * The chart has fewer values than there are, as for a long period: a start
   * can be this much earlier, in milliseconds
   */
  imprecision?: number
}

export interface LevelReportOptions {
  config: ChartConfig
  resources: Record<string, Series>
  levels: ThresholdLevel[]
  /** Those of the legend, for the names and what is hidden */
  legendItems: LegendItem[]
  getLoadState: (requestKey: string) => LoadState
  period?: [Date, Date]
}

/** The length of a time step in milliseconds, undefined when it is not fixed */
function getTimeStep({ header }: Series): number | undefined {
  const seconds: Record<string, number> = {
    second: 1,
    minute: 60,
    hour: 3600,
    day: 86_400,
    week: 604_800,
  }
  const { timeStep } = header
  if (!timeStep || !('unit' in timeStep)) return undefined
  const { unit, multiplier = 1 } = timeStep
  const step = seconds[unit]
  return step && 1000 * step * Number(multiplier)
}

/** The item of the legend with the marks of a series of the chart */
function createLegendLookup(items: LegendItem[], config: ChartConfig) {
  const byMark = new Map(
    items.flatMap((item) =>
      item.markIds.map((id) => [toMarkId(id), item] as const),
    ),
  )
  return (series: ChartSeries) => {
    const markId = `${config.series.indexOf(series)}:${series.id}`
    return byMark.get(markId) ?? byMark.get(`${markId}:0`)
  }
}

const isDrawn = ({ visibleInPlot, type }: ChartSeries) =>
  visibleInPlot !== false && type !== 'dummy'

/** A line and its points can be two items for the same values */
function getUnique(items: ChartSeries[]): ChartSeries[] {
  return [
    ...new Map(items.map((item) => [item.dataResources.join(), item])).values(),
  ]
}

function toSeriesAbove(
  scan: LevelScan,
  period: [Date, Date] | undefined,
): Pick<SeriesAbove, 'isFromPeriodStart' | 'isUntilPeriodEnd'> {
  // The first value of a series can be up to a step after the start
  const step = scan.second === undefined ? 0 : scan.second - scan.first
  const [start, end] = period?.map(Number) ?? []
  return {
    isFromPeriodStart: scan.startsAbove && scan.first <= start + step,
    isUntilPeriodEnd:
      scan.endsAbove && scan.passages === 1 && scan.last >= end - step,
  }
}

/**
 * Which series are above each visible level, when, and by how much, only from
 * values that are loaded and drawn. A level is compared with the series that it
 * is configured for, as only those have its unit and datum. Every other series
 * is counted with the reason, so that nothing is left to be read as "below".
 */
export function getLevelReport({
  config,
  resources,
  levels,
  legendItems,
  getLoadState,
  period,
}: LevelReportOptions): LevelReport {
  const findLegendItem = createLegendLookup(legendItems, config)
  const lookup = createSeriesLookup(resources)
  const drawn = getUnique(config.series.filter(isDrawn))
  const byLine = new Map(levels.map((level) => [level.id, level]))
  let imprecision = 0

  function getReason(item: ChartSeries): LeftOut | undefined {
    if (findLegendItem(item)?.hidden) return 'hidden'
    if (item.dataResources.length > 1) return 'area'
    const [key] = item.dataResources
    const loaded = getResources(key, resources)
    if (loaded.some(({ ensemble }) => ensemble)) return 'ensemble'
    const state = getLoadState(key)
    if (state !== 'loaded') return state
    return loaded.length === 0 ? 'noValues' : undefined
  }

  /** How much earlier it can be above when the chart has not all time steps */
  function addImprecision(resource: Series, { hasGaps, startStep }: LevelScan) {
    const step = getTimeStep(resource)
    // More than a missing step: the step before the start has no value
    if (!step || !startStep || hasGaps) return
    imprecision = Math.max(imprecision, startStep - step)
  }

  function addScan(result: LevelPassages, item: ChartSeries, scan: LevelScan) {
    if (scan.passages === 0) {
      result[scan.isBelow ? 'below' : 'notAbove']++
      result.hasGaps ||= scan.hasGaps
      return
    }
    result.above.push({
      ...scan,
      ...toSeriesAbove(scan, period),
      id: `${config.series.indexOf(item)}:${item.id}`,
      name:
        findLegendItem(item)?.shortName ||
        getSeriesName(item, lookup) ||
        item.id,
    })
    addImprecision(resources[item.dataResources[0]], scan)
  }

  function getPassages({
    id,
    name,
    value: text,
    lineIds,
  }: LegendLevel): LevelPassages {
    const lines = lineIds.flatMap((lineId) => byLine.get(lineId) ?? [])
    const { value } = lines[0]
    const configured = new Set(
      lines
        .flatMap(({ sources }) => sources)
        .map(({ item }) => item.dataResources.join()),
    )
    const result: LevelPassages = {
      id,
      name,
      value: text,
      above: [],
      below: 0,
      notAbove: 0,
      hasGaps: false,
      leftOut: {},
    }
    const leaveOut = (reason: LeftOut) => {
      result.leftOut[reason] = (result.leftOut[reason] ?? 0) + 1
    }
    for (const item of drawn) {
      const isConfigured = configured.has(item.dataResources.join())
      const reason = isConfigured ? getReason(item) : 'otherLevels'
      const scan = reason
        ? undefined
        : scanLevel(resources[item.dataResources[0]].data ?? [], value)
      if (scan) addScan(result, item, scan)
      else leaveOut(reason ?? 'noValues')
    }
    result.above.sort((a, b) => a.start! - b.start!)
    return result
  }

  const rows = new Map(
    legendItems
      .flatMap((item) => item.levels ?? [])
      .filter(({ hidden }) => !hidden)
      // A level in several groups has a row in each of them
      .map((level) => [level.lineIds.join(), level]),
  )
  return {
    period,
    levels: [...rows.values()].map(getPassages),
    ...(imprecision > 0 ? { imprecision } : {}),
  }
}
