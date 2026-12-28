import { DateTime, Duration, type DurationLikeObject } from 'luxon'
import { toDisplayDateTime } from '@/lib/date/timeZone'
import type { SelectedPeriod } from '@/stores/systemTime'
import {
  intervalToDateRange,
  type IntervalItem,
  type LabeledIntervalItem,
} from './interval'
import { toExclusiveEnd } from './stepPeriod'

/**
 * The period in the URL query, as start and end with a slash in between:
 *
 * - a fixed period as two times with their offset, the end exclusive:
 *   `2026-05-03T00:00+02:00/2026-05-23T00:00+02:00`;
 * - a moving period as two durations from now: `-P7D/PT0S` is the last week,
 *   `-P1D/P2D` from a day ago until in two days. A side that is the one of each
 *   display is `..`: `-P7D/..`.
 *
 * Without it the default of each display applies.
 */
export const PERIOD_QUERY = 'period'

const OPEN = '..'
const MAX_LENGTH = 100
const TIME_WITH_OFFSET =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}[\d:.]*(?:Z|[+-]\d{2}:\d{2})$/

function toTimeText(date: Date): string | undefined {
  const time = toDisplayDateTime(date)
  // Old local times can have an offset with seconds, which ISO 8601 has not
  const exact = Number.isInteger(time.offset) ? time : time.toUTC()
  return (
    exact.toISO({ suppressMilliseconds: true, suppressSeconds: true }) ??
    undefined
  )
}

/** The sign goes first, as in `-P7D`, and not `P-7D` */
function toDurationText(offset: DurationLikeObject | undefined): string {
  if (!offset) return OPEN
  const duration = Duration.fromObject(offset)
  const isBefore = Object.values(duration.toObject()).some((value) => value < 0)
  return isBefore ? `-${duration.negate().toISO()}` : `${duration.toISO()}`
}

function intervalToQuery({ start, end }: IntervalItem): string | undefined {
  if (!start && !end) return undefined
  return `${toDurationText(start)}/${toDurationText(end)}`
}

/** The text of a period for the URL, undefined for the default */
export function periodToQuery(period: SelectedPeriod): string | undefined {
  const { interval, start, end } = period
  if (typeof interval === 'object') return intervalToQuery(interval)
  if (interval === 'default' || !start || !end) return undefined
  const times = [toTimeText(start), toTimeText(toExclusiveEnd(end))]
  return times.every(Boolean) ? times.join('/') : undefined
}

/** The same for the same period, also when it is written in another zone */
export function getPeriodKey(period: SelectedPeriod): string | undefined {
  const { interval, start, end } = period
  if (interval !== 'custom' || !start || !end) return periodToQuery(period)
  return `${start.getTime()}/${toExclusiveEnd(end).getTime()}`
}

/** As in the fields of the period: a year of four digits */
function isUsable(date: Date): boolean {
  const year = date.getUTCFullYear()
  return year >= 1000 && year <= 9999
}

const areUsable = (dates: (Date | undefined)[]) => {
  const [start, end] = dates
  return (
    dates.every((date) => !date || isUsable(date)) &&
    (!start || !end || start < end)
  )
}

function readDuration(text: string): DurationLikeObject | undefined {
  const duration = Duration.fromISO(text)
  if (!duration.isValid) return undefined
  const offset = duration.toObject()
  return Object.keys(offset).length > 0 ? offset : undefined
}

function readInterval(sides: string[], now: Date): IntervalItem | undefined {
  const [start, end] = sides.map((side) =>
    side === OPEN ? undefined : readDuration(side),
  )
  // A side that is not open and has no duration is not readable
  const isRead = [start, end].every((side, i) => !!side || sides[i] === OPEN)
  if (!isRead || (!start && !end)) return undefined
  const interval = { start, end }
  return areUsable(intervalToDateRange(interval, now)) ? interval : undefined
}

/**
 * Reads a period from the URL: only times and durations, of which the end is
 * after the start. Undefined for anything else.
 * @param presets - The configured periods; one with the same window has a name.
 */
export function periodFromQuery(
  value: unknown,
  now: Date,
  presets: LabeledIntervalItem[] = [],
): SelectedPeriod | undefined {
  if (typeof value !== 'string' || value.length > MAX_LENGTH) return undefined
  // A plus that is not encoded arrives as a space
  const sides = value.replaceAll(' ', '+').split('/')
  if (sides.length !== 2) return undefined

  if (sides.every((side) => TIME_WITH_OFFSET.test(side))) {
    const [start, end] = sides.map((side) => DateTime.fromISO(side).toJSDate())
    return areUsable([start, end])
      ? { interval: 'custom', start, end }
      : undefined
  }
  const interval = readInterval(sides, now)
  if (!interval) return undefined
  const text = intervalToQuery(interval)
  const preset = presets.find((item) => intervalToQuery(item) === text)
  return { interval: preset ?? interval }
}
