import { median } from 'd3'
import { isReliableData } from '@/lib/charts/dataFromResources'
import type { ChartConfig } from '@/lib/charts/types/ChartConfig'
import type { ChartSeries } from '@/lib/charts/types/ChartSeries'
import type { DisplayRun } from '@/lib/runs/displayRuns'
import { getSeriesRuns } from '@/lib/runs/seriesRuns'
import {
  createSeriesLookup,
  getSeriesName,
  getSeriesUnit,
} from '@/lib/series/seriesHeaderName'
import { clipSeries } from '@/lib/timeseries/shownPeriod'
import type { Series } from '@/lib/timeseries/timeSeries'
import type { SeriesData } from '@/lib/timeseries/types/SeriesData'
import { getResources } from './chartMarks'
import type { LegendItem } from './legend'
import { scanLevel, type LevelScan } from './levelPassages'
import {
  createLegendLookup,
  getDrawnSeries,
  getLevelReport,
  getTimeStep,
  type LevelReport,
  type LoadState,
} from './levelReport'
import { isSameValue } from './thresholdGroups'
import type { ThresholdLevel } from './thresholds'

/** A value and its time in milliseconds */
export interface ValueAt {
  value: number
  time: number
}

/**
 * What the values do at their end:
 * - `rising`: the last value is the highest one, as in the comparison of runs;
 *   or the values only go up in the last part, by a visible amount
 * - `falling`: the values only go down in the last part, by a visible amount
 * - `steady`: the values hardly change in the last part
 * - `atHighest`: the last value is as high as the highest one, which was earlier
 */
export type Trend = 'rising' | 'falling' | 'steady' | 'atHighest'

/** What a series does with a level, in all of its values in view */
export type LevelFact = {
  /** The name and value of the level */
  name: string
  text: string
} & (
  | { type: 'stays' }
  | {
      type: 'above' | 'below'
      from: number
      until: number
      /** The last value is at this side too: when it ends is not known */
      isOpen: boolean
      /** That last value is the one at the end of the period */
      isUntilPeriodEnd: boolean
      /** It comes at this side again after this time */
      isAgain: boolean
    }
)

/** Of which time the values are; without a run there is no T0 */
export type ValuesPart =
  /** `onlyUntilT0`: the period in view goes on after T0, the values do not */
  | { type: 'all' | 'beforeT0' | 'onlyUntilT0' }
  /** From another time than its own T0, when the runs share a later one */
  | { type: 'forecast'; from?: number }

export interface ValuesSummary {
  part: ValuesPart
  /** Only one value, or all values are equal */
  single?: ValueAt
  equal?: number
  now?: number
  last?: ValueAt
  /** Of an accumulation, e.g. rain in each time step */
  total?: number
  highest?: ValueAt
  /** The highest value is that of one time step of an accumulation */
  isPerStep?: boolean
  /** Not all time steps are there, so there can be a higher value */
  isAbout?: boolean
  /** A higher value before the part of the forecast */
  earlier?: ValueAt
  trend?: Trend
  hasGaps: boolean
  /** The first and last value, when the period in view is longer */
  noneBefore?: number
  noneAfter?: number
}

/** Why a series has no values that can be put in words */
export type SeriesProblem =
  | 'failed'
  | 'partlyFailed'
  | 'noValues'
  | 'unreliable'
  | 'ensemble'
  | 'area'

export interface SeriesSummary {
  name: string
  unit: string
  digits: number
  run?: DisplayRun
  /** Of another run than the first one, which has more words */
  isShort: boolean
  /**
   * What is still to be said of the run: `t0` with several runs, as the names of
   * the series can be equal, and `none` with one run that is named before
   */
  runText: 'all' | 't0' | 'none'
  problem?: SeriesProblem
  values?: ValuesSummary
  levels: LevelFact[]
}

/**
 * What can be said when no series is above a level:
 * - `none`: all values are known, and no level is crossed
 * - `shown`: the same, but the user has hidden a level or a series
 * - `comparable`: not of each series, see `notCompared`
 * - `missing`: only of the values that are there
 * - `reached`: a value is equal to a level
 */
export type NoCrossing = 'none' | 'shown' | 'comparable' | 'missing' | 'reached'

export interface ChartSummary {
  /** `notLoaded`: the user moved to a part of which not all is asked */
  state: 'ready' | 'loading' | 'notLoaded'
  series: SeriesSummary[]
  /** The number of series after those */
  more: number
  /** The number of these that are above a level or cross one */
  moreWithLevels: number
  /** Undefined without levels, and when a series is above one */
  noCrossing?: NoCrossing
  /**
   * The number of series that FEWS has no level for, or that cannot be compared
   * with one. They can be above a line that is in the chart for another series.
   */
  notCompared: number
  period?: [Date, Date]
  /** See `LevelReport` */
  imprecision?: number
}

export interface ChartSummaryOptions {
  config: ChartConfig
  resources: Record<string, Series>
  levels: ThresholdLevel[]
  legendItems: LegendItem[]
  getLoadState: (requestKey: string) => LoadState
  /** The period of the values, when it is known */
  loadedPeriod?: [Date, Date]
  /** The part of it that the chart shows */
  view?: [Date, Date]
  now?: number
  runs?: readonly DisplayRun[]
  forecastLegend?: string
  /** The decimals of a value in the legend */
  getDigits: (axisIndex: number) => number
}

/** More would take too long to listen to */
const MAX_SERIES = 4
/** The part of the time that the end is, and the fewest values in it */
const END_PART = 0.1
const MIN_END_VALUES = 4
/** The parts of the range that are a visible change, and hardly a change */
const VISIBLE_CHANGE = 0.05
const NO_CHANGE = 0.01
/** In time steps, as FEWS leaves out others when it thins a long period */
const MIN_GAP = 3
/** The view and the period of the values are not exactly equal */
const PERIOD_TOLERANCE = 60_000
/** Not a level: only for the highest value */
const NO_LEVEL = Infinity

const hasNumbers = ({ type }: ChartSeries) =>
  ['line', 'marker', 'bar', 'area'].includes(type)

/** Also of values in radians */
const isCircular = (
  { name }: ChartSeries,
  unit: string,
  { header }: Series,
): boolean =>
  /^(°|º|deg(ree)?s?|grad)([ _]?(n|t|north|nord|true))?$/i.test(unit) ||
  /direction|richtung/i.test(`${name} ${header.parameter ?? ''}`)

/** Kept by what they are made of, as a scan is kept by its values */
const clippedSeries = new WeakMap<Series, { key: string; series: Series }>()

function clip(series: Series, [startTime, endTime]: [Date, Date]): Series {
  const key = `${startTime.getTime()} ${endTime.getTime()}`
  const known = clippedSeries.get(series)
  if (known?.key === key) return known.series
  const clipped = clipSeries(series, { startTime, endTime })
  clippedSeries.set(series, { key, series: clipped })
  return clipped
}

const laterValues = new WeakMap<
  SeriesData[],
  { start: number; data: SeriesData[] }
>()

function sliceFrom(data: SeriesData[], start: number): SeriesData[] {
  const known = laterValues.get(data)
  if (known?.start === start) return known.data
  const index = data.findIndex(({ x }) => x !== null && Number(x) >= start)
  let later: SeriesData[] = []
  if (index === 0) later = data
  else if (index > 0) later = data.slice(index)
  laterValues.set(data, { start, data: later })
  return later
}

const negatedValues = new WeakMap<SeriesData[], SeriesData[]>()

/** To find when a series is below a level by the same rules as above it */
function negate(data: SeriesData[]): SeriesData[] {
  let negated = negatedValues.get(data)
  if (!negated) {
    negated = data.map((event) => ({
      ...event,
      y: event.y === null ? null : -event.y,
    }))
    negatedValues.set(data, negated)
  }
  return negated
}

const isValue = (event: SeriesData): event is SeriesData & { y: number } =>
  event.x !== null &&
  event.y !== null &&
  Number.isFinite(event.y) &&
  isReliableData(event)

interface Points {
  values: ValueAt[]
  min: number
  sum: number
  /** The usual time between two of all time steps, also without a value */
  usualStep: number
}
const pointsOfData = new WeakMap<SeriesData[], Points>()

function getPoints(data: SeriesData[]): Points {
  let points = pointsOfData.get(data)
  if (!points) {
    const values = data
      .filter(isValue)
      .map(({ x, y }) => ({ time: Number(x), value: y }))
    points = {
      values,
      min: values.reduce((min, { value }) => Math.min(min, value), Infinity),
      sum: values.reduce((sum, { value }) => sum + value, 0),
      usualStep:
        median(
          data.slice(1),
          ({ x }, index) => Number(x) - Number(data[index].x),
        ) ?? 0,
    }
    pointsOfData.set(data, points)
  }
  return points
}

/**
 * The value at a time, by the rule of the legend: that of the nearest time step.
 * Undefined when that one is missing, when a time step is missing there, and
 * before the first and after the last value.
 */
function getValueAt(
  data: SeriesData[],
  time: number,
  step: number | undefined,
): number | undefined {
  const next = data.findIndex(({ x }) => x !== null && Number(x) >= time)
  if (next < 0) return undefined
  const after = Number(data[next].x) - time
  if (next === 0 && after > 0) return undefined
  const before = next === 0 ? Infinity : time - Number(data[next - 1].x)
  if (step && Math.min(before, after) > step / 2) return undefined
  const nearest = data[after < before ? next : next - 1]
  return isValue(nearest) ? nearest.y : undefined
}

/**
 * Only what is clear. A last value that is the highest one is still rising, as
 * the comparison of runs says too. Else the last tenth of the time decides, with
 * four values at least: these only go up or only go down, together by 5% of the
 * range of all values or more; or all of these are within 1% of that range.
 */
export function getTrend(data: SeriesData[]): Trend | undefined {
  const scan = scanLevel(data, NO_LEVEL)
  if (!scan) return undefined
  if (scan.endsAtMax) return scan.maxTime === scan.last ? 'rising' : 'atHighest'
  const { values, min } = getPoints(data)
  const start = scan.last - (scan.last - scan.first) * END_PART
  const count = values.filter(({ time }) => time >= start).length
  const end = values.slice(-Math.max(count, MIN_END_VALUES))
  if (end.length < MIN_END_VALUES || end.length === values.length)
    return undefined
  // A value is missing in between
  if (data.some((event) => Number(event.x) > end[0].time && !isValue(event)))
    return undefined

  const range = scan.max - min
  const levels = end.map(({ value }) => value)
  if (Math.max(...levels) - Math.min(...levels) <= range * NO_CHANGE)
    return 'steady'
  const change = levels.at(-1)! - levels[0]
  if (Math.abs(change) < range * VISIBLE_CHANGE) return undefined
  const isOneWay = levels.every(
    (value, index) =>
      index === 0 || (value - levels[index - 1]) * Math.sign(change) >= 0,
  )
  if (!isOneWay) return undefined
  return change > 0 ? 'rising' : 'falling'
}

/** What is known of a series before it is described */
interface Member {
  item: ChartSeries
  /** Only its values in view */
  series: Series
  scan: LevelScan
  step: number | undefined
  run?: DisplayRun
}

const hasForecast = ({ run, scan }: Member) =>
  !!run && scan.last > run.t0.getTime()

/**
 * From the latest T0 on, as the comparison of runs does: the values before that
 * are not of a forecast in each run. A run that ends earlier has its own T0.
 */
function getForecastStart(member: Member, latestT0: number) {
  const t0 = member.run!.t0.getTime()
  return member.scan.last > latestT0 ? Math.max(t0, latestT0) : t0
}

function getPart(
  member: Member,
  latestT0: number,
  view: [Date, Date] | undefined,
): { part: ValuesPart; start?: number } {
  if (!member.run) return { part: { type: 'all' } }
  if (!hasForecast(member)) {
    const goesOn = !view || view[1] > member.run.t0
    return { part: { type: goesOn ? 'onlyUntilT0' : 'beforeT0' } }
  }
  const start = getForecastStart(member, latestT0)
  const isOwnT0 = start === member.run.t0.getTime()
  return {
    part: { type: 'forecast', ...(isOwnT0 ? {} : { from: start }) },
    start,
  }
}

const getUsualStep = ({ series, step = 0 }: Member) =>
  Math.max(step, getPoints(series.data!).usualStep)

/** Some of the time steps are not in the chart, as for a long period */
const isThinned = ({ scan, step }: Member) => !!step && scan.longestStep > step

/** Without a value in between, or without the time steps for a longer time */
const hasGaps = (member: Member) =>
  member.scan.hasGaps ||
  member.scan.longestStep > getUsualStep(member) * MIN_GAP

/** The ends of the period in view without values; a time step is no gap */
function getMissingEnds(
  member: Member,
  view: [Date, Date] | undefined,
): Pick<ValuesSummary, 'noneBefore' | 'noneAfter'> {
  if (!view) return {}
  const { scan, run } = member
  const step = getUsualStep(member)
  let [start, end] = view.map(Number)
  // A forecast has no values before its T0, a hindcast none after it
  const t0 = run?.t0.getTime()
  if (t0 !== undefined && scan.last > t0) start = Math.max(start, t0)
  else if (t0 !== undefined) end = Math.min(end, t0)
  return {
    ...(scan.first - start > step ? { noneBefore: scan.first } : {}),
    ...(end - scan.last > step ? { noneAfter: scan.last } : {}),
  }
}

/** Undefined for the sum of a rate, or when some of the values are not there */
function getTotal(
  member: Member,
  data: SeriesData[],
  unit: string,
): number | undefined {
  const isWhole = !!member.step && !hasGaps(member) && !isThinned(member)
  return isWhole && !unit.includes('/') ? getPoints(data).sum : undefined
}

/** The values that are described: of a forecast only those from its start */
function getValues(
  { series }: Member,
  start: number | undefined,
  view: [Date, Date] | undefined,
  isAccumulation: boolean,
): SeriesData[] {
  const all = series.data!
  const from = start ?? view?.[0].getTime()
  if (from === undefined) return all
  if (!isAccumulation) return start === undefined ? all : sliceFrom(all, from)
  // The amount at the start is that of the time step before it
  const later = sliceFrom(all, from + 1)
  return later.some(isValue) ? later : all
}

interface DescribeContext {
  latestT0: number
  view?: [Date, Date]
  now?: number
  isShort: boolean
  digits: number
}

/** The value now, and the last one when that was before now */
function getNow(
  { series, scan, step }: Member,
  last: ValueAt,
  { view, now, isShort }: DescribeContext,
): Pick<ValuesSummary, 'now' | 'last'> {
  if (isShort || now === undefined) return {}
  if (view && (now < Number(view[0]) || now > Number(view[1]))) return {}
  const value = getValueAt(series.data!, now, step)
  if (value !== undefined) return { now: value }
  return now > scan.last ? { last } : {}
}

function describeValues(
  member: Member,
  unit: string,
  context: DescribeContext,
): ValuesSummary {
  const { latestT0, view, isShort, digits } = context
  const { item, series, scan } = member
  const { part, start } = getPart(member, latestT0, view)
  const isAccumulation = series.header.valueType === 'accumulative'
  const data = getValues(member, start, view, isAccumulation)
  const own = scanLevel(data, NO_LEVEL)!
  const { values, min } = getPoints(data)
  const isPerStep = item.type === 'bar' || isAccumulation
  const circular = isCircular(item, unit, series)
  const summary: ValuesSummary = {
    part,
    hasGaps: hasGaps(member),
    ...getMissingEnds(member, view),
  }
  const last = values.at(-1)!
  const hasEarlier =
    start !== undefined && !circular && !isSameValue(scan.max, own.max)
  if (hasEarlier) summary.earlier = { value: scan.max, time: scan.maxTime }
  if (values.length === 1) return { ...summary, single: last }
  // Also when the difference is not to be seen, in the chart or the legend
  const isEqual = min.toFixed(digits) === own.max.toFixed(digits)
  if (isEqual) return { ...summary, equal: own.max }

  const current = isPerStep ? {} : getNow(member, last, context)
  // It has no highest value: 359 degrees is next to 1 degree
  if (circular)
    return { ...summary, ...(current.now === undefined ? { last } : current) }

  const highest = { value: own.max, time: own.maxTime }
  // Not the same value twice
  if (highest.time === last.time) delete current.last
  const described: ValuesSummary = {
    ...summary,
    ...current,
    highest,
    isPerStep: isAccumulation,
    isAbout: isThinned(member),
  }
  if (isShort) return described
  if (isAccumulation) described.total = getTotal(member, data, unit)
  // Between the values that are left out it can go the other way
  const hasTrend = !isPerStep && !described.isAbout
  return hasTrend ? { ...described, trend: getTrend(data) } : described
}

/**
 * The levels that say the most about a series. Nothing tells the chart which
 * level is one for low water, so the side is that of the values: a series that
 * starts above a level goes below it, and one that starts below goes above.
 */
function getLevelFacts(
  report: LevelReport,
  id: string,
  data: SeriesData[],
  numbers: Map<string, number>,
): LevelFact[] {
  const found = report.passages.flatMap(({ levels, above }) => {
    const series = above.find((candidate) => candidate.id === id)
    return series
      ? levels.map((level) => ({
          level: {
            value: numbers.get(level.id)!,
            name: level.name,
            text: level.value,
          },
          series,
        }))
      : []
  })
  found.sort((a, b) => b.level.value - a.level.value)
  const always = found.filter(
    ({ series }) =>
      series.startsAbove && series.endsAbove && series.passages === 1,
  )
  const up = found.find(({ series }) => !series.startsAbove)
  const downs = found.filter(
    (entry) => entry.series.startsAbove && !always.includes(entry),
  )
  const facts: LevelFact[] = []
  if (up) {
    const { level, series } = up
    facts.push({
      type: 'above',
      name: level.name,
      text: level.text,
      from: series.start!,
      until: series.end!,
      isOpen: series.endsAbove,
      isUntilPeriodEnd: series.isUntilPeriodEnd,
      isAgain: series.passages > 1,
    })
  }
  // The lowest one that it is really below, not only equal to
  for (const { level, series } of downs.toReversed()) {
    const scan = scanLevel(negate(data), -level.value)
    if (!scan?.passages) continue
    facts.push({
      type: 'below',
      name: level.name,
      text: level.text,
      from: scan.start!,
      until: scan.end!,
      isOpen: scan.endsAbove,
      isUntilPeriodEnd: series.valuesUntil === undefined,
      isAgain: scan.passages > 1,
    })
    break
  }
  if (facts.length > 0 || always.length === 0) return facts
  const [{ level }] = always
  return [{ type: 'stays', name: level.name, text: level.text }]
}

const isWithin = (
  [start, end]: [Date, Date],
  [loadedStart, loadedEnd]: [Date, Date],
) =>
  +start >= +loadedStart - PERIOD_TOLERANCE &&
  +end <= +loadedEnd + PERIOD_TOLERANCE

/**
 * What a chart shows, for a text: only from the values that are loaded and in
 * view, and of the series that are not hidden. The levels are those of
 * `getLevelReport`, the forecast is that of the comparison of runs.
 */
export function getChartSummary(options: ChartSummaryOptions): ChartSummary {
  const { config, levels, legendItems, loadedPeriod } = options
  const view = options.view ?? loadedPeriod
  const findLegendItem = createLegendLookup(legendItems, config)
  const visible = getDrawnSeries(config).filter(
    (item) => hasNumbers(item) && !findLegendItem(item)?.hidden,
  )
  const summary: ChartSummary = {
    state: 'ready',
    series: [],
    more: 0,
    moreWithLevels: 0,
    notCompared: 0,
    period: view,
  }
  const getStates = (item: ChartSeries) =>
    item.dataResources.map(options.getLoadState)
  if (visible.some((item) => getStates(item).includes('loading')))
    return { ...summary, state: 'loading' }
  if (view && loadedPeriod && !isWithin(view, loadedPeriod))
    return { ...summary, state: 'notLoaded' }

  const resources = view
    ? Object.fromEntries(
        Object.entries(options.resources).map(([key, series]) => [
          key,
          clip(series, view),
        ]),
      )
    : options.resources
  const report = getLevelReport({ ...options, resources, period: view })
  const seriesRuns = getSeriesRuns(
    config.series,
    createSeriesLookup(resources),
    options.runs ?? [],
    options.forecastLegend,
  )

  const entries = visible.map((item) => {
    const index = config.series.indexOf(item)
    const id = `${index}:${item.id}`
    const loaded = getResources(item.dataResources[0], resources)
    const problem = getProblem(item, loaded, getStates(item))
    const [series] = loaded
    const run = seriesRuns[index]?.run
    const member: Member | undefined = problem
      ? undefined
      : {
          item,
          series,
          scan: scanLevel(series.data!, NO_LEVEL)!,
          step: getTimeStep(series),
          run,
        }
    const name = getSeriesName(item, options.resources) || item.id
    return { item, id, name, problem, member, run }
  })
  const members = entries.flatMap(({ member }) => member ?? [])
  const latestT0 = Math.max(
    ...members.filter(hasForecast).map(({ run }) => run!.t0.getTime()),
  )
  const runsInOrder = [
    ...new Set(entries.flatMap(({ run }) => run ?? [])),
  ].sort(compareRuns)

  const lines = new Map(levels.map(({ id, value }) => [id, value]))
  const numbers = new Map(
    legendItems
      .flatMap((item) => item.levels ?? [])
      .map(({ id, lineIds }) => [id, lines.get(lineIds[0])!]),
  )
  const described = entries
    .map((entry) => ({
      ...entry,
      levels: entry.member
        ? getLevelFacts(report, entry.id, entry.member.series.data!, numbers)
        : [],
      place: getPlace(entry, runsInOrder),
    }))
    .sort(
      (a, b) =>
        getLevelRank(a.levels) - getLevelRank(b.levels) || a.place - b.place,
    )
  const shown = described.slice(0, MAX_SERIES)
  const others = described.slice(MAX_SERIES)

  const isSeveral = new Set(shown.flatMap(({ run }) => run ?? [])).size > 1
  summary.series = shown.map(
    ({ item, name, run, problem, member, levels }, index) => {
      const unit = getSeriesUnit(item, options.resources)
      const digits = options.getDigits(item.options.y.axisIndex)
      const isShort = !!run && run !== runsInOrder[0]
      const isNamed = shown.slice(0, index).some((other) => other.run === run)
      const later = isSeveral ? 't0' : 'none'
      return {
        name,
        unit,
        digits,
        run,
        isShort,
        runText: isNamed ? later : 'all',
        problem,
        values:
          member &&
          describeValues(member, unit, {
            latestT0,
            view,
            now: options.now,
            isShort,
            digits,
          }),
        levels,
      }
    },
  )
  summary.more = others.length
  summary.moreWithLevels = others.filter(({ levels }) => levels.length).length
  Object.assign(summary, compareWithLevels(report, entries, view, options))
  const imprecision = Math.max(
    0,
    ...members
      .filter(isThinned)
      .map(({ scan, step }) => scan.longestStep - step!),
  )
  if (imprecision > 0) summary.imprecision = imprecision
  return summary
}

function getProblem(
  item: ChartSeries,
  loaded: Series[],
  states: LoadState[],
): SeriesProblem | undefined {
  if (states.includes('failed'))
    return states.every((state) => state === 'failed')
      ? 'failed'
      : 'partlyFailed'
  if (item.dataResources.length > 1) return 'area'
  if (loaded.some(({ ensemble }) => ensemble)) return 'ensemble'
  const data = loaded[0]?.data ?? []
  if (data.some(isValue)) return undefined
  return data.some(({ y }) => y !== null && Number.isFinite(y))
    ? 'unreliable'
    : 'noValues'
}

/** The current run first, then by number, then the newest */
const compareRuns = (a: DisplayRun, b: DisplayRun) =>
  Number(!!b.isCurrent) - Number(!!a.isCurrent) ||
  (a.index ?? Infinity) - (b.index ?? Infinity) ||
  b.t0.getTime() - a.t0.getTime()

/**
 * The first run comes first, then the forecasts of the others: these say more
 * than what these runs have before T0. One without a run is with the first run.
 */
function getPlace({ run, member }: Entry, runs: DisplayRun[]): number {
  if (!run) return 0
  const place = runs.indexOf(run)
  if (!member || hasForecast(member)) return place
  return place === 0 ? 0.5 : runs.length + place
}

/** A series that crosses a level first, then one that stays above it */
function getLevelRank(facts: LevelFact[]): number {
  if (facts.length === 0) return 2
  return facts[0].type === 'stays' ? 1 : 0
}

interface Entry {
  item: ChartSeries
  problem?: SeriesProblem
  member?: Member
  run?: DisplayRun
}

/** What can be said of all series and levels together */
function compareWithLevels(
  { passages }: LevelReport,
  entries: Entry[],
  view: [Date, Date] | undefined,
  { levels, legendItems }: ChartSummaryOptions,
): Partial<ChartSummary> {
  if (passages.length === 0) return {}
  const keys = new Set(
    levels
      .flatMap(({ sources }) => sources)
      .map(({ item }) => item.dataResources.join()),
  )
  const isComparable = ({ item, problem }: Entry) =>
    keys.has(item.dataResources.join()) &&
    problem !== 'ensemble' &&
    problem !== 'area'
  const comparable = entries.filter(isComparable)
  const compared = comparable.flatMap(({ member }) => member ?? [])
  if (compared.length === 0) return {}
  const notCompared = entries.length - comparable.length
  if (passages.some(({ above }) => above.length > 0)) return { notCompared }

  const isReached = passages.some(
    ({ notAbove, partly }) =>
      notAbove > 0 || partly.some(({ isBelow }) => !isBelow),
  )
  if (isReached) return { notCompared, noCrossing: 'reached' }
  const isMissing =
    compared.length < comparable.length ||
    compared.some(
      (member) =>
        hasGaps(member) ||
        isThinned(member) ||
        Object.keys(getMissingEnds(member, view)).length > 0,
    )
  if (isMissing) return { notCompared, noCrossing: 'missing' }
  if (notCompared > 0) return { notCompared, noCrossing: 'comparable' }
  const isHidden =
    passages.some(({ leftOut }) => leftOut.hidden) ||
    legendItems.some((item) => item.levels?.some(({ hidden }) => hidden))
  return { notCompared, noCrossing: isHidden ? 'shown' : 'none' }
}
