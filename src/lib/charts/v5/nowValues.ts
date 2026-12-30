import { bisector } from 'd3'
import { isValue } from '@/lib/charts/dataFromResources'
import type { SeriesData } from '@/lib/timeseries/types/SeriesData'
import type { MarkSource } from './chartMarks'
import { isAmountPerStep, NOW_DISTANCE } from './chartSummary'
import {
  getLegendValue,
  type LegendValue,
  type LegendValueContext,
} from './legendValues'

export interface NowValueContext extends Omit<
  LegendValueContext,
  'time' | 'samples'
> {
  /** In milliseconds */
  now: number
  getUnit: (markId: string) => string
  /** Whether the last value that is there is the last one of the period */
  isLoaded: (source: MarkSource) => boolean
  isSameDay: (time: number, now: number) => boolean
}

const MINUTE = 60_000
/** A value this much ahead of now is that of now, as clocks differ */
const MOST_AHEAD = 5 * MINUTE

/** Not of bars and other amounts of a time step, which are not of a moment */
const isOfMoment = (source: MarkSource, unit: string) =>
  source.item.type !== 'bar' &&
  source.resources.every(
    (series) => !isAmountPerStep({ item: source.item, series }, unit),
  )

/** The value of a series that says what it is now */
interface Latest {
  time: number
  isNow: boolean
  /** It has no later value */
  isLast: boolean
}

const getTime = (event: SeriesData) => Number(event.x)
const { right } = bisector<SeriesData, number>(getTime)

/** The first row with a value, from a row on */
function findValueRow(data: SeriesData[], from: number, step: 1 | -1) {
  for (let row = from; row >= 0 && row < data.length; row += step)
    if (isValue(data[row])) return row
  return undefined
}

/**
 * The last value until now, or the next one when that is only minutes ahead. It
 * is the value of now for half a time step, as long as others follow. After that
 * it is only the last one that is known. Undefined before the first value.
 */
function findLatest(data: SeriesData[], now: number): Latest | undefined {
  const row = right(data, now)
  const next = data[row] as SeriesData | undefined
  const isLast = findValueRow(data, row, 1) === undefined
  if (next && isValue(next) && getTime(next) - now <= MOST_AHEAD)
    return { time: getTime(next), isNow: true, isLast }
  const last = findValueRow(data, row - 1, -1)
  if (last === undefined) return undefined
  const time = getTime(data[last])
  if (isLast) return { time, isNow: now - time < MINUTE, isLast }

  const steps = [data[last - 1], data[last + 1]].flatMap((event) =>
    event ? [Math.abs(getTime(event) - time)] : [],
  )
  const longest = Math.min(Math.min(...steps) / 2, NOW_DISTANCE)
  return { time, isNow: now - time <= longest, isLast }
}

/**
 * What a legend item has without a chosen time: its value now, or the last one
 * before now. A value of another time says so, and undefined says nothing: for
 * values that start later, or of which the time is not clear.
 */
export function getNowValue(
  markIds: string[],
  { now, getUnit, isLoaded, isSameDay, ...context }: NowValueContext,
): LegendValue | undefined {
  const marks = markIds.map((id) => ({ id, source: context.getSource(id) }))
  const isEachOfMoment = marks.every(
    ({ id, source }) => source && isOfMoment(source, getUnit(id)),
  )
  if (!isEachOfMoment) return undefined

  const found = marks.flatMap(({ id, source }) =>
    source!.resources.flatMap(({ data }) => {
      const latest = data && findLatest(data, now)
      return latest ? [{ ...latest, id, source: source! }] : []
    }),
  )
  // One name can be of the measurements and of the forecast after them
  const going = found.filter(({ isLast }) => !isLast)
  const last = Math.max(...found.map(({ time }) => time))
  const used =
    going.length > 0 ? going : found.filter(({ time }) => time === last)
  // While another period loads there can be later values
  if (going.length === 0 && !used.every(({ source }) => isLoaded(source)))
    return undefined
  if (new Set(used.map(({ time }) => time)).size !== 1) return undefined

  const [{ time }] = used
  const ids = new Set(used.map(({ id }) => id))
  const value = getLegendValue([...ids], { ...context, time })
  if (value?.state !== 'value') return undefined
  const isOfNow = used.every(({ isNow }) => isNow)
  const isSameMinute = Math.floor(time / MINUTE) === Math.floor(now / MINUTE)
  if (isOfNow) return { ...value, says: 'now', ...(!isSameMinute && { time }) }
  return {
    ...value,
    time,
    says: isSameDay(time, now) ? 'time' : 'shortDateTime',
  }
}
