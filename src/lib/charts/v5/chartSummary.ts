import { median } from 'd3'
import { isValue } from '@/lib/charts/dataFromResources'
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
import { getLevelFacts, type LevelFact } from './levelFacts'
import { scanLevel, type LevelScan } from './levelPassages'
import {
  createLegendLookup,
  getDrawnSeries,
  getLevelReport,
  getLongestStep,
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
 * - `rising`: the last value is the highest one, after a visible rise; or the
 *   values only go up in the last part, by a visible amount
 * - `falling`: the values only go down in the last part, by a visible amount
 * - `steady`: the values hardly change in the last part
 * - `atHighest`: the last value is as high as the highest one, which was earlier
 */
export type Trend = 'rising' | 'falling' | 'steady' | 'atHighest'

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
  /** A line between two values can still go through the period in view */
  | 'onlyAround'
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
  /** Whether the values of the series are in the table */
  inTable?: 'all' | 'some'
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
/** The last time steps, and how fast it changes in these at least */
const RECENT_STEPS = 3
const MIN_PACE = 0.25
/** At most, of a value without a fixed time step to be the one of now */
export const NOW_DISTANCE = 3_600_000
/** More than the legend has, only to tell a value from a level */
export const MORE_DIGITS = 6
/** Not a level: only for the highest value */
export const NO_LEVEL = Infinity

const hasNumbers = ({ type }: ChartSeries) =>
  ['line', 'marker', 'bar', 'area'].includes(type)

/** Also of values in radians */
export const isCircular = (
  { name }: ChartSeries,
  unit: string,
  { header }: Series,
): boolean =>
  /^(°|º|deg(ree)?s?|gra(ad|den|d))([ _]?(n|t|north|nord|true))?$/i.test(
    unit,
  ) || /direction|richtung|richting/i.test(`${name} ${header.parameter ?? ''}`)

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
  { index: number; data: SeriesData[] }
>()

/** The same array as before until the start passes a value, as time does */
export function sliceFrom(data: SeriesData[], start: number): SeriesData[] {
  const known = laterValues.get(data)
  const index = data.findIndex(({ x }) => x !== null && Number(x) >= start)
  if (known?.index === index) return known.data
  let later: SeriesData[] = []
  if (index === 0) later = data
  else if (index > 0) later = data.slice(index)
  laterValues.set(data, { index, data: later })
  return later
}

interface Points {
  values: ValueAt[]
  sum: number
  /** The usual time between two of all time steps, also without a value */
  usualStep: number
}
const pointsOfData = new WeakMap<SeriesData[], Points>()

export function getPoints(data: SeriesData[]): Points {
  let points = pointsOfData.get(data)
  if (!points) {
    const values = data
      .filter(isValue)
      .map(({ x, y }) => ({ time: Number(x), value: y }))
    points = {
      values,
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
 * Undefined when that one is missing, when it is not near, and before the first
 * and after the last value.
 */
function getValueAt(
  data: SeriesData[],
  time: number,
  distance: number,
): number | undefined {
  const next = data.findIndex(({ x }) => x !== null && Number(x) >= time)
  if (next < 0) return undefined
  const after = Number(data[next].x) - time
  if (next === 0 && after > 0) return undefined
  const before = next === 0 ? Infinity : time - Number(data[next - 1].x)
  if (Math.min(before, after) > distance) return undefined
  const nearest = data[after < before ? next : next - 1]
  return isValue(nearest) ? nearest.y : undefined
}

export const isSameText = (a: number, b: number, digits: number) =>
  a.toFixed(digits) === b.toFixed(digits)

/** The last tenth of the time, with four values at least */
function getEnd(values: ValueAt[], { first, last }: LevelScan): ValueAt[] {
  const start = last - (last - first) * END_PART
  const count = values.filter(({ time }) => time >= start).length
  return values.slice(-Math.max(count, MIN_END_VALUES))
}

/** Some of these values are far apart, or one is missing in between */
function hasGapIn(data: SeriesData[], values: ValueAt[]): boolean {
  const longest = getLongestStep(getPoints(data).usualStep * MIN_GAP)
  const [first, last] = [values[0].time, values.at(-1)!.time]
  return (
    values.some(
      ({ time }, index) => index > 0 && time - values[index - 1].time > longest,
    ) ||
    data.some(
      (event) =>
        Number(event.x) > first && Number(event.x) < last && !isValue(event),
    )
  )
}

/**
 * Not when it was almost the same as its last value for a while, nor when it
 * hardly changed in the last time steps, compared with the end as a whole
 */
function isStillChanging(
  values: ValueAt[],
  end: ValueAt[],
  { min, max, first, last }: LevelScan,
  usualStep: number,
  digits: number,
): boolean {
  const { value: lastValue } = values.at(-1)!
  const longest = ((last - first) * END_PART) / 2
  const isOther = ({ value }: ValueAt) =>
    Math.abs(value - lastValue) > (max - min) * NO_CHANGE &&
    !isSameText(value, lastValue, digits)
  const reached = values[values.findLastIndex(isOther) + 1]
  if (last - reached.time > longest) return false

  const recent = last - Math.min(longest, usualStep * RECENT_STEPS)
  const before = values.slice(0, -1).findLast(({ time }) => time <= recent)
  const getPace = ({ time, value }: ValueAt) =>
    Math.abs(lastValue - value) / (last - time)
  return !!before && getPace(before) > getPace(end[0]) * MIN_PACE
}

/** The last value is the only highest one, by a visible amount */
function isNewHighest(
  end: ValueAt[],
  { min, max, maxTime, endsAtMax, last }: LevelScan,
): boolean {
  const lowest = Math.min(...end.map(({ value }) => value))
  const isVisible = max - lowest >= (max - min) * VISIBLE_CHANGE
  return endsAtMax && maxTime === last && isVisible
}

function getEndTrend(
  values: ValueAt[],
  end: ValueAt[],
  range: number,
): Trend | undefined {
  if (end.length < MIN_END_VALUES || end.length === values.length)
    return undefined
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

/**
 * Only what is clear, from the last tenth of the time, with four values at
 * least and no gap in it. It is steady when all of these are within 1% of the
 * range of all values. It is rising or falling when these only go one way,
 * together by 5% of that range, and also rising when the last value is that much
 * above the lowest one of these. But not when `isStillChanging` says no, and it
 * is not rising to a value that it had before as its highest one.
 */
export function getTrend(
  data: SeriesData[],
  digits: number,
): Trend | undefined {
  const scan = scanLevel(data, NO_LEVEL)
  if (!scan) return undefined
  const { values, usualStep } = getPoints(data)
  const end = getEnd(values, scan)
  if (hasGapIn(data, end)) return undefined
  const trend = getEndTrend(values, end, scan.max - scan.min)
  if (trend === 'steady') return trend
  const isChanging = isStillChanging(values, end, scan, usualStep, digits)
  if (!scan.endsAtMax) return isChanging ? trend : undefined
  return isChanging && isNewHighest(end, scan) ? 'rising' : 'atHighest'
}

/** What is known of a series before it is described */
export interface Member {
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

export const getUsualStep = ({ series, step = 0 }: Member) =>
  Math.max(step, getPoints(series.data!).usualStep)

/** Some of the time steps are not in the chart, as for a long period */
export const isThinned = ({ scan, step }: Member) =>
  !!step && scan.longestStep > getLongestStep(step)

/** Without a value in between, or without the time steps for a longer time */
export const hasGaps = (member: Member) =>
  member.scan.hasGaps ||
  member.scan.longestStep > getUsualStep(member) * MIN_GAP

/** The ends of the period in view without values; a time step is no gap */
function getMissingEnds(
  member: Member,
  view: [Date, Date] | undefined,
): Pick<ValuesSummary, 'noneBefore' | 'noneAfter'> {
  if (!view) return {}
  const { scan, run } = member
  const step = getLongestStep(getUsualStep(member))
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

/** Per time or area, such as m3/s, m3 s-1 and m³ s⁻¹ */
function isRate(unit: string): boolean {
  return /\/|[a-z](?:-|\^-|⁻)[1-9¹²³]/i.test(unit)
}

/** Undefined for the sum of a rate, or when some of the values are not there */
function getTotal(
  member: Member,
  data: SeriesData[],
  unit: string,
): number | undefined {
  const isWhole = !!member.step && !hasGaps(member) && !isThinned(member)
  return isWhole && !isRate(unit) ? getPoints(data).sum : undefined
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
  const distance = step
    ? getLongestStep(step) / 2
    : Math.min(getPoints(series.data!).usualStep, NOW_DISTANCE)
  const value = getValueAt(series.data!, now, distance)
  if (value !== undefined) return { now: value }
  return now > scan.last ? { last } : {}
}

/** Since when it is as high, when that is not only its last value */
export function getHighest(
  values: ValueAt[],
  { max, maxTime, endsAtMax }: LevelScan,
  trend: Trend | undefined,
  digits: number,
): ValueAt {
  const isSame = ({ value }: ValueAt) => isSameText(value, max, digits)
  const isReached = endsAtMax && trend !== 'rising'
  const time = isReached ? values.find(isSame)!.time : maxTime
  return { value: max, time }
}

/**
 * An amount in each time step, such as rain. FEWS can also have this type for a
 * rate, such as a discharge: as a line that is read as any other value.
 */
export function isAmountPerStep(
  { item, series }: Pick<Member, 'item' | 'series'>,
  unit: string,
): boolean {
  const isLineOfRate = item.type !== 'bar' && isRate(unit)
  return series.header.valueType === 'accumulative' && !isLineOfRate
}

function describeValues(
  member: Member,
  unit: string,
  context: DescribeContext,
): ValuesSummary {
  const { latestT0, view, isShort, digits } = context
  const { item, series, scan } = member
  const { part, start } = getPart(member, latestT0, view)
  const isAccumulation = isAmountPerStep(member, unit)
  const data = getValues(member, start, view, isAccumulation)
  const own = scanLevel(data, NO_LEVEL)!
  const { values } = getPoints(data)
  const isPerStep = item.type === 'bar' || isAccumulation
  const circular = isCircular(item, unit, series)
  const summary: ValuesSummary = {
    part,
    hasGaps: hasGaps(member),
    ...getMissingEnds(member, view),
  }
  const last = values.at(-1)!
  const hasEarlier =
    start !== undefined && !circular && !isSameText(scan.max, own.max, digits)
  if (hasEarlier) summary.earlier = { value: scan.max, time: scan.maxTime }
  if (values.length === 1) return { ...summary, single: last }
  // Also when the difference is not to be seen, in the chart or the legend
  if (isSameText(own.min, own.max, digits))
    return { ...summary, equal: own.max }

  const current = isPerStep ? {} : getNow(member, last, context)
  // It has no highest value: 359 degrees is next to 1 degree
  if (circular)
    return { ...summary, ...(current.now === undefined ? { last } : current) }

  const trend = getTrend(data, digits)
  const highest = getHighest(values, own, trend, digits)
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
  return hasTrend ? { ...described, trend } : described
}

/** Whether each value is at the same side of the levels in the text as it is */
export function isAtItsSide(
  {
    single,
    equal,
    now,
    last,
    highest,
    earlier,
  }: Omit<ValuesSummary, 'part' | 'hasGaps'>,
  digits: number,
  levels: Pick<LevelFact, 'value'>[],
): boolean {
  const values = [single, last, highest, earlier]
    .map((one) => one?.value)
    .concat(equal, now)
    .filter((value) => value !== undefined)
  const isRight = (value: number, level: number) =>
    isSameValue(value, level) ||
    Math.sign(Number(value.toFixed(digits)) - level) ===
      Math.sign(value - level)
  return levels.every((level) =>
    values.every((value) => isRight(value, level.value)),
  )
}

/** With more decimals when "always 4.0" would be above a level of 4 */
function describeWithLevels(
  member: Member,
  unit: string,
  context: DescribeContext,
  levels: LevelFact[],
): Pick<SeriesSummary, 'values' | 'digits'> {
  let { digits } = context
  const most = digits + MORE_DIGITS
  let values = describeValues(member, unit, context)
  while (digits < most && !isAtItsSide(values, digits, levels)) {
    digits++
    values = describeValues(member, unit, { ...context, digits })
  }
  return { values, digits }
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
    const problem =
      getProblem(item, loaded, getStates(item)) ??
      getNoValues(loaded[0], options.resources[item.dataResources[0]], view)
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
  // A failed one is always named, and not instead of one with values
  const known = described.filter((entry) => !isFailed(entry))
  const shown = [...known.slice(0, MAX_SERIES), ...described.filter(isFailed)]
  const others = known.slice(MAX_SERIES)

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
        run,
        isShort,
        runText: isNamed ? later : 'all',
        problem,
        digits,
        levels,
        ...(member &&
          describeWithLevels(
            member,
            unit,
            { latestT0, view, now: options.now, isShort, digits },
            levels,
          )),
      }
    },
  )
  summary.more = others.length
  summary.moreWithLevels = others.filter(({ levels }) => levels.length).length
  Object.assign(summary, compareWithLevels(report, entries, view, options))
  summary.inTable = getInTable(visible, config)
  const imprecision = Math.max(
    0,
    ...members
      .filter(isThinned)
      .map(({ scan, step }) => scan.longestStep - step!),
  )
  if (imprecision > 0) summary.imprecision = imprecision
  return summary
}

const isFailed = ({ problem }: Entry) =>
  problem === 'failed' || problem === 'partlyFailed'

function getInTable(
  visible: ChartSeries[],
  { series }: ChartConfig,
): ChartSummary['inTable'] {
  const getKey = ({ dataResources }: ChartSeries) => dataResources.join()
  // A line and its points can be two items for the same values
  const keys = new Set(
    series.filter(({ visibleInTable }) => visibleInTable).map(getKey),
  )
  const count = visible.filter((item) => keys.has(getKey(item))).length
  if (count === 0) return undefined
  return count === visible.length ? 'all' : 'some'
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
  return loaded.some(({ ensemble }) => ensemble) ? 'ensemble' : undefined
}

/** Why a series has no value in view; undefined when it has one */
function getNoValues(
  inView: Series | undefined,
  whole: Series | undefined,
  view: [Date, Date] | undefined,
): SeriesProblem | undefined {
  const data = inView?.data ?? []
  if (data.some(isValue)) return undefined
  if (data.some(({ y }) => y !== null && Number.isFinite(y)))
    return 'unreliable'
  const times = (whole?.data ?? []).filter(isValue).map(({ x }) => Number(x))
  const isAround =
    view && times[0] < Number(view[0]) && times.at(-1)! > Number(view[1])
  return isAround ? 'onlyAround' : 'noValues'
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
  return facts.every(({ type }) => type === 'stays') ? 1 : 0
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
