import { isReliableData } from '@/lib/charts/dataFromResources'
import type { SeriesData } from '@/lib/timeseries/types/SeriesData'
import { isSameValue } from './thresholdGroups'

/** What the loaded values of one series have to do with one level */
export interface LevelScan {
  /** The times above the level, also when values are missing in between */
  passages: number
  /** The first of these: the times of its first and last value above */
  start?: number
  end?: number
  /** It has no value before that start: when it came above is not known */
  startsAbove: boolean
  /** The last value is above too: when it ends is not known */
  endsAbove: boolean
  /** The highest value of the series and when it is first reached */
  max: number
  maxTime: number
  /** All values are below, so none is equal to the level either */
  isBelow: boolean
  /** Values are missing or unreliable between the first and the last one */
  hasGaps: boolean
  /** The times of the first, second and last value */
  first: number
  second?: number
  last: number
  /** The time between the value before the start and the start */
  startStep?: number
}

/** The times and values, NaN for one that is missing or unreliable */
interface Values {
  times: Float64Array
  values: Float64Array
}

/** Read once for all levels, as the events themselves are slow to go through */
function toValues(data: SeriesData[]): Values {
  const times = new Float64Array(data.length)
  const values = new Float64Array(data.length)
  let count = 0
  for (const event of data) {
    const { x, y } = event
    const time = Number(x)
    if (x === null || !Number.isFinite(time)) continue
    times[count] = time
    values[count] =
      y !== null && Number.isFinite(y) && isReliableData(event) ? y : Number.NaN
    count++
  }
  return { times: times.subarray(0, count), values: values.subarray(0, count) }
}

const createScan = (time: number, value: number): LevelScan => ({
  passages: 0,
  startsAbove: false,
  endsAbove: false,
  max: value,
  maxTime: time,
  isBelow: true,
  hasGaps: false,
  first: time,
  last: time,
})

/** Adds the start of a time above; the start and end are of the first one */
function startPassage(result: LevelScan, time: number) {
  result.passages++
  if (result.passages > 1) return
  result.start = time
  // The scan has no other value yet when this is the first one
  if (time === result.first) result.startsAbove = true
  else result.startStep = time - result.last
}

function addValue(
  result: LevelScan,
  time: number,
  value: number,
  level: number,
) {
  const isEqual = isSameValue(value, level)
  const isAbove = value > level && !isEqual
  if (value > result.max) {
    result.max = value
    result.maxTime = time
  }
  if (isAbove && !result.endsAbove) startPassage(result, time)
  if (isAbove && result.passages === 1) result.end = time
  if (isAbove || isEqual) result.isBelow = false
  result.endsAbove = isAbove
  result.last = time
}

function scan({ times, values }: Values, level: number): LevelScan | undefined {
  let result: LevelScan | undefined
  let wasMissing = false
  for (let index = 0; index < times.length; index++) {
    const value = values[index]
    if (Number.isNaN(value)) {
      wasMissing = true
      continue
    }
    const time = times[index]
    if (result) {
      result.second ??= time
      result.hasGaps ||= wasMissing
    } else {
      result = createScan(time, value)
    }
    addValue(result, time, value, level)
    wasMissing = false
  }
  return result
}

// By the values themselves, which are another array after each answer
const scans = new WeakMap<
  SeriesData[],
  { values: Values; byLevel: Map<number, LevelScan | undefined> }
>()

/**
 * When a series is above a level, from the values that the chart draws: missing
 * and unreliable ones do not count. A time is always that of a value, so one
 * that comes above between two values or during a gap is above from the first
 * value that is. A gap does not end a passage when the values on both sides are
 * above. Undefined for a series without values.
 */
export function scanLevel(
  data: SeriesData[],
  level: number,
): LevelScan | undefined {
  let known = scans.get(data)
  if (!known) {
    known = { values: toValues(data), byLevel: new Map() }
    scans.set(data, known)
  }
  const { values, byLevel } = known
  if (!byLevel.has(level)) byLevel.set(level, scan(values, level))
  return byLevel.get(level)
}
