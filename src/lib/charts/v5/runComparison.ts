import type { SeriesData } from '@/lib/timeseries/types/SeriesData'
import { hasMissingValues, scanLevel, type LevelScan } from './levelPassages'
import { isSameValue } from './thresholdGroups'

export interface ComparedLevel {
  value: number
  /** Several when levels of this value have other names */
  names: string[]
}

export interface RunValues {
  t0: Date
  data: SeriesData[]
  /** The time step in milliseconds, undefined when it is not fixed */
  step?: number
}

/** What a run does with a level in the time that both runs cover */
export type RunPassage =
  /** Above from this value on; it has one before it that is not above */
  | { type: 'from'; time: number }
  /** Above at the first value: when it came above is not in this time */
  | { type: 'fromStart' }
  /**
   * Above at this value, its first one, which is not at the start of the time:
   * when it came above is not known. Two runs share no such time.
   */
  | { type: 'fromFirst'; time: number }
  /** Only above after the time that both runs cover, first at this value */
  | { type: 'later'; time: number }
  | { type: 'below' }
  /** Not above, but a value is equal to the level or values are missing */
  | { type: 'notAbove' }

export interface LevelComparison {
  /** More than one when neither run is above any of them */
  levels: ComparedLevel[]
  current: RunPassage
  previous: RunPassage
  /** Current minus previous in milliseconds, when that says something */
  difference?: number
}

export interface RunMaximum {
  max: number
  maxTime: number
  /** Values are missing in this time, also at its start or end */
  hasGaps: boolean
  /** The highest value is its last one, so how high it gets is not known */
  isRising: boolean
  /** The end of a run that is as high there as at `maxTime`, so not rising */
  flatUntil?: number
  /** The last value of the run, when that is before the end of the period */
  endsAt?: number
  /** A higher value after the time that both runs cover */
  later?: { max: number; maxTime: number }
}

export interface RunComparison {
  /** The first and last time that both runs have in their forecast */
  start: number
  end: number
  levels: LevelComparison[]
  current: RunMaximum
  previous: RunMaximum
  /** Of the maxima, current minus previous; undefined when not comparable */
  difference?: { value: number; time?: number }
  /** See `LevelReport` */
  imprecision?: number
}

export interface CompareOptions {
  current: RunValues
  previous: RunValues
  levels: ComparedLevel[]
  /** The end of the period of the values */
  periodEnd?: Date
  /** The time to compare, when more runs than these two have to share it */
  shared?: SharedTime
}

export interface SharedTime {
  /** The latest T0: the values before it are not of a forecast in each run */
  t0: number
  start: number
  end: number
}

/** All digits that FEWS gives, as numbers of single precision */
const PRECISION = 7
/** Not a level: only for the range and the highest value */
const NO_LEVEL = Infinity

export const toShownValue = (value: number) =>
  Number(value.toPrecision(PRECISION))

const countDecimals = (value: number) =>
  String(value).split('.')[1]?.length ?? 0

/** Without the digits that only come from subtracting: 0.30000000000000004 */
function subtract(a: number, b: number): number {
  const [first, second] = [toShownValue(a), toShownValue(b)]
  const decimals = Math.max(countDecimals(first), countDecimals(second))
  return Number((first - second).toFixed(Math.min(decimals, 20)))
}

const slice = (data: SeriesData[], start: number, end = Infinity) =>
  data.filter(({ x }) => x !== null && Number(x) >= start && Number(x) <= end)

/** The values of the forecast of a run, split by the shared time */
interface SplitValues {
  before: SeriesData[]
  shared: SeriesData[]
  /** Those of the shared time and after it */
  fromStart: SeriesData[]
  /** A value is missing in the shared time, its first and last one included */
  hasGaps: boolean
  /** The longest time between two steps that is at least partly shared */
  longestStep: number
}

function splitValues(
  data: SeriesData[],
  start: number,
  end: number,
): SplitValues {
  const shared = slice(data, start, end)
  let longestStep = 0
  for (let index = 1; index < data.length; index++) {
    const [from, to] = [Number(data[index - 1].x), Number(data[index].x)]
    if (from < end && to > start) longestStep = Math.max(longestStep, to - from)
  }
  return {
    before: data.filter(({ x }) => Number(x) < start),
    shared,
    fromStart: slice(data, start),
    hasGaps: hasMissingValues(shared),
    longestStep,
  }
}

function getPassage(
  { before, shared, fromStart, hasGaps }: SplitValues,
  sharedStart: number,
  level: number,
): RunPassage {
  const { first, start, startsAbove, isBelow } = scanLevel(shared, level)!
  if (startsAbove) {
    // Without a value at the shared start, the one before it says whether the
    // run was above already
    const wasAbove =
      first === sharedStart || scanLevel(before, level)?.endsAbove
    if (wasAbove === undefined) return { type: 'fromFirst', time: first }
    if (wasAbove) return { type: 'fromStart' }
  }
  if (start !== undefined) return { type: 'from', time: start }
  const later = scanLevel(fromStart, level)?.start
  if (later !== undefined) return { type: 'later', time: later }
  return { type: isBelow && !hasGaps ? 'below' : 'notAbove' }
}

function getMaximum(
  { step = 0 }: RunValues,
  forecast: LevelScan,
  shared: LevelScan,
  hasGaps: boolean,
  end: number,
  periodEnd: Date | undefined,
): RunMaximum {
  const { max, maxTime } = shared
  const { last } = forecast
  // It can have risen before the shared time
  const isRising = last === end && (shared.endsAtMax || forecast.endsAtMax)
  const reach = Math.max(step, forecast.longestStep)
  return {
    max,
    maxTime,
    hasGaps,
    isRising,
    ...(isRising && maxTime < last ? { flatUntil: last } : {}),
    ...(periodEnd && last + reach < periodEnd.getTime()
      ? { endsAt: last }
      : {}),
    ...(forecast.maxTime > end && forecast.max > max
      ? { later: { max: forecast.max, maxTime: forecast.maxTime } }
      : {}),
  }
}

/** One entry for all levels that neither of the runs is above */
function mergeLevels(levels: LevelComparison[]): LevelComparison[] {
  const merged = new Map<string, LevelComparison>()
  for (const [index, level] of levels.entries()) {
    const types = [level.current.type, level.previous.type]
    const isPassed = types.some(
      (type) => type !== 'below' && type !== 'notAbove',
    )
    const key = isPassed ? `${index}` : types.join()
    const same = merged.get(key)
    if (same) same.levels.push(...level.levels)
    else merged.set(key, level)
  }
  return [...merged.values()]
}

/** Levels of the same value are one line in the chart */
export function getUniqueLevels(
  levels: { value: number; name: string }[],
): ComparedLevel[] {
  const unique: ComparedLevel[] = []
  for (const { value, name } of levels) {
    if (!Number.isFinite(value)) continue
    let same = unique.find((level) => isSameValue(level.value, value))
    if (!same) {
      same = { value, names: [] }
      unique.push(same)
    }
    if (name && !same.names.includes(name)) same.names.push(name)
  }
  return unique.toSorted((a, b) => a.value - b.value)
}

export const getForecast = ({ data }: RunValues, t0: number) => {
  const values = slice(data, t0)
  return { data: values, scan: scanLevel(values, NO_LEVEL) }
}

/**
 * Two runs of one series, only over the time that the forecasts of both have
 * values for: neither the values before T0 nor those that only one of them has
 * say anything about the difference. Undefined without such a time.
 */
export function compareRuns(
  options: CompareOptions,
): RunComparison | undefined {
  const comparison = compareEachLevel(options)
  return comparison && { ...comparison, levels: mergeLevels(comparison.levels) }
}

/** As `compareRuns`, with each of the levels in their own order */
export function compareEachLevel({
  current,
  previous,
  levels,
  periodEnd,
  shared,
}: CompareOptions): RunComparison | undefined {
  const t0 = shared?.t0 ?? Math.max(current.t0.getTime(), previous.t0.getTime())
  const runs = [current, previous].map((run) => {
    const { data, scan } = getForecast(run, t0)
    return { run, data, forecast: scan }
  })
  const [first, second] = runs.map(({ forecast }) => forecast)
  if (!first || !second) return undefined

  const start = shared?.start ?? Math.max(first.first, second.first)
  const end = shared?.end ?? Math.min(first.last, second.last)
  // Once, as a scan is kept by its values
  const split = runs.map(({ data }) => splitValues(data, start, end))
  const [ofCurrent, ofPrevious] = split
  const currentScan = scanLevel(ofCurrent.shared, NO_LEVEL)
  const previousScan = scanLevel(ofPrevious.shared, NO_LEVEL)
  if (!currentScan || !previousScan) return undefined

  const imprecision = Math.max(
    0,
    ...runs.map(({ run }, index) =>
      run.step ? split[index].longestStep - run.step : 0,
    ),
  )
  const hasGaps = ofCurrent.hasGaps || ofPrevious.hasGaps
  /** Neither missing values nor missing time steps can explain it */
  const getTimeDifference = (a: number, b: number) =>
    !hasGaps && (a === b || Math.abs(a - b) > imprecision) ? a - b : undefined

  /** Before the shared time, so that is not the first time in that run */
  const wasAbove = (level: number) =>
    split.some(({ before }) => scanLevel(before, level)?.passages)
  const compared = levels.map((level): LevelComparison => {
    const a = getPassage(ofCurrent, start, level.value)
    const b = getPassage(ofPrevious, start, level.value)
    return {
      levels: [level],
      current: a,
      previous: b,
      difference:
        a.type === 'from' && b.type === 'from' && !wasAbove(level.value)
          ? getTimeDifference(a.time, b.time)
          : undefined,
    }
  })

  const maxima = {
    current: getMaximum(
      current,
      first,
      currentScan,
      ofCurrent.hasGaps,
      end,
      periodEnd,
    ),
    previous: getMaximum(
      previous,
      second,
      previousScan,
      ofPrevious.hasGaps,
      end,
      periodEnd,
    ),
  }
  // A maximum of the shared time that is not the one of the run says nothing
  const isWhole = ({ isRising, max }: RunMaximum, forecast: LevelScan) =>
    !isRising && forecast.max <= max
  const canCompare =
    !hasGaps &&
    imprecision === 0 &&
    isWhole(maxima.current, first) &&
    isWhole(maxima.previous, second)
  return {
    start,
    end,
    levels: compared,
    ...maxima,
    ...(canCompare
      ? {
          difference: {
            value: subtract(currentScan.max, previousScan.max),
            time: getTimeDifference(currentScan.maxTime, previousScan.maxTime),
          },
        }
      : {}),
    ...(imprecision > 0 ? { imprecision } : {}),
  }
}
