import type { ChartConfig } from '@/lib/charts/types/ChartConfig'
import type { ChartSeries } from '@/lib/charts/types/ChartSeries'
import {
  createSeriesLookup,
  getSeriesName,
} from '@/lib/series/seriesHeaderName'
import type { Series } from '@/lib/timeseries/timeSeries'
import { getResources } from './chartMarks'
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
  /** It has values for a part of the period: not above, but only from here */
  valuesFrom?: number
  /** Not above at the end, but only until here */
  valuesUntil?: number
}

/** Why a series is not compared with a level, although the chart has it */
export type LeftOut =
  | 'ensemble'
  | 'area'
  | 'hidden'
  | 'loading'
  | 'failed'
  | 'noValues'
  /** It has levels of its own, but not this one */
  | 'otherLevels'

/** Series that are not above, but have values for a part of the period only */
export interface SeriesPartly {
  names: string[]
  /** Some of the values are equal to the level: not above, but not below */
  isBelow: boolean
  hasGaps: boolean
  /** The time of the first value, when that is after the start of the period */
  from?: number
  /** The time of the last value, when that is before the end of the period */
  until?: number
}

export interface ReportedLevel {
  id: string
  name: string
  /** With the unit */
  value: string
}

export interface LevelPassages {
  /** One or more in the order of the legend, of which all of this is the same */
  levels: ReportedLevel[]
  /** By the time that they come above, the first one first */
  above: SeriesAbove[]
  /** The number of series that are below for the whole period */
  below: number
  /** The number of those not above, of which a value is equal to the level */
  notAbove: number
  /** Those that say nothing of a part of the period */
  partly: SeriesPartly[]
  /** Some of those with values for the whole period have gaps in them */
  hasGaps: boolean
  leftOut: Partial<Record<LeftOut, number>>
}

export interface LevelReport {
  /** The period of the values, when it is known */
  period?: [Date, Date]
  passages: LevelPassages[]
  /** The names of the series for which FEWS has no level at all */
  withoutLevels: string[]
  /**
   * The chart has fewer values than there are, as for a long period: a start
   * can be this much earlier, in milliseconds, and a short peak can be missing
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
export function getTimeStep({ header }: Series): number | undefined {
  const seconds: Record<string, number> = {
    second: 1,
    minute: 60,
    hour: 3600,
    day: 86_400,
    week: 604_800,
  }
  const { timeStep } = header
  if (!timeStep || !('unit' in timeStep)) return undefined
  const {
    unit,
    multiplier = 1,
    divider = 1,
  } = timeStep as {
    unit: string
    multiplier?: number | string
    divider?: number | string
  }
  const step = (1000 * seconds[unit] * Number(multiplier)) / Number(divider)
  return Number.isFinite(step) ? step : undefined
}

const HOUR = 3_600_000

/** A day has an hour more when the clock goes back, so no step is left out */
export const getLongestStep = (step: number) =>
  step >= 24 * HOUR ? step + HOUR : step

/** The item of the legend with the marks of a series of the chart */
export function createLegendLookup(items: LegendItem[], config: ChartConfig) {
  const byMark = new Map(
    items.flatMap((item) => item.markIds.map((id) => [id, item] as const)),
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

/** The series of a chart that are drawn, each of them once */
export const getDrawnSeries = (config: ChartConfig): ChartSeries[] =>
  getUnique(config.series.filter(isDrawn))

/**
 * Whether the values of a series cover the start and end of the period. The
 * first and last value can be less than a time step from it; without a fixed
 * time step nothing is known of the time next to a value.
 */
function getCoverage(
  { first, last }: LevelScan,
  period: [Date, Date] | undefined,
  step = 0,
) {
  const [start, end] = period?.map(Number) ?? []
  const isNear = (distance: number) => distance <= 0 || distance < step
  return {
    start: start !== undefined && isNear(first - start),
    end: end !== undefined && isNear(end - last),
  }
}

function addPartly(
  partly: SeriesPartly[],
  name: string,
  { isBelow, hasGaps, first, last }: LevelScan,
  coverage: ReturnType<typeof getCoverage>,
) {
  const from = coverage.start ? undefined : first
  const until = coverage.end ? undefined : last
  const same = partly.find(
    (other) =>
      other.isBelow === isBelow &&
      other.hasGaps === hasGaps &&
      other.from === from &&
      other.until === until,
  )
  if (same) same.names.push(name)
  else partly.push({ names: [name], isBelow, hasGaps, from, until })
}

interface Comparison {
  result: LevelPassages
  /** The keys of the series that have the level */
  compared: string[]
}

/**
 * One entry for levels that say the same of the same series, at the place of
 * the first one. Equal counts of other series are not the same.
 */
function mergeLevels(comparisons: Comparison[]): LevelPassages[] {
  const merged = new Map<string, LevelPassages>()
  for (const { result, compared } of comparisons) {
    const { levels, ...rest } = result
    const key = JSON.stringify([compared, rest])
    const same = merged.get(key)
    if (same) same.levels.push(...levels)
    else merged.set(key, result)
  }
  return [...merged.values()]
}

/**
 * Which series are above each visible level, when, and by how much, only from
 * values that are loaded and drawn. A level is compared with the series that it
 * is configured for, as only those have its unit and datum. Every other series
 * is counted or named with the reason, so that nothing is left to be read as
 * "below".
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
  const drawn = getDrawnSeries(config)
  const byLine = new Map(levels.map((level) => [level.id, level]))
  const keysWithLevels = new Set(
    levels
      .flatMap(({ sources }) => sources)
      .map(({ item }) => item.dataResources.join()),
  )
  const hasLevels = (item: ChartSeries) =>
    keysWithLevels.has(item.dataResources.join())
  const withLevels = drawn.filter(hasLevels)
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

  const getName = (item: ChartSeries) =>
    findLegendItem(item)?.shortName || getSeriesName(item, lookup) || item.id

  function addScan(result: LevelPassages, item: ChartSeries, scan: LevelScan) {
    const step = getTimeStep(resources[item.dataResources[0]])
    if (step && scan.longestStep > getLongestStep(step))
      imprecision = Math.max(imprecision, scan.longestStep - step)
    const coverage = getCoverage(scan, period, step)
    if (scan.passages > 0) {
      result.above.push({
        ...scan,
        isFromPeriodStart: scan.startsAbove && coverage.start,
        isUntilPeriodEnd: scan.endsAbove && coverage.end,
        valuesFrom: scan.startsAbove || coverage.start ? undefined : scan.first,
        valuesUntil: scan.endsAbove || coverage.end ? undefined : scan.last,
        id: `${config.series.indexOf(item)}:${item.id}`,
        name: getName(item),
      })
      return
    }
    if (coverage.start && coverage.end) {
      result.hasGaps ||= scan.hasGaps
      result[scan.isBelow ? 'below' : 'notAbove']++
    } else {
      addPartly(result.partly, getName(item), scan, coverage)
    }
  }

  function getPassages({
    id,
    name,
    value: text,
    lineIds,
  }: LegendLevel): Comparison {
    const lines = lineIds.flatMap((lineId) => byLine.get(lineId) ?? [])
    const { value } = lines[0]
    const configured = new Set(
      lines
        .flatMap(({ sources }) => sources)
        .map(({ item }) => item.dataResources.join()),
    )
    const result: LevelPassages = {
      levels: [{ id, name, value: text }],
      above: [],
      below: 0,
      notAbove: 0,
      partly: [],
      hasGaps: false,
      leftOut: {},
    }
    const leaveOut = (reason: LeftOut) => {
      result.leftOut[reason] = (result.leftOut[reason] ?? 0) + 1
    }
    for (const item of withLevels) {
      const isConfigured = configured.has(item.dataResources.join())
      const reason = isConfigured ? getReason(item) : 'otherLevels'
      const scan = reason
        ? undefined
        : scanLevel(resources[item.dataResources[0]].data ?? [], value)
      if (scan) addScan(result, item, scan)
      else leaveOut(reason ?? 'noValues')
    }
    result.above.sort((a, b) => a.start! - b.start!)
    return {
      result,
      compared: [...configured].sort((a, b) => a.localeCompare(b)),
    }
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
    passages: mergeLevels([...rows.values()].map(getPassages)),
    withoutLevels: drawn.filter((item) => !hasLevels(item)).map(getName),
    ...(imprecision > 0 ? { imprecision } : {}),
  }
}
