import { DateTime } from 'luxon'
import {
  getDisplayTimeZone,
  SYSTEM_TIME_ZONE,
  toDisplayDateTime,
  toDisplayDateTimeInputValue,
} from '@/lib/date/timeZone'
import { getPeriodPrecision } from './periodLabel'

/** The end is exclusive */
export type Period = [start: Date, end: Date]

/** A period of whole days ends in the last millisecond of a day */
export function toExclusiveEnd(end: Date): Date {
  return end.getMilliseconds() === 999 ? new Date(end.getTime() + 1) : end
}

/** The first and last day, as ISO dates, of a period of whole days */
export function getWholeDays([start, end]: Period):
  | [string, string]
  | undefined {
  if (getPeriodPrecision(start, end) === 'time') return undefined
  return [
    toDisplayDateTime(start).toFormat('yyyy-MM-dd'),
    toDisplayDateTime(end.getTime() - 1).toFormat('yyyy-MM-dd'),
  ]
}

/** Whole months or days to move by, also when the clock changes in between */
function getCalendarStep([start, end]: Period) {
  const from = toDisplayDateTime(start)
  const to = toDisplayDateTime(end)
  const precision = getPeriodPrecision(start, end)
  if (precision === 'month' || precision === 'year') {
    return { months: Math.round(to.diff(from, 'months').months) }
  }
  const isSameClock = from.toFormat('HH:mm:ss') === to.toFormat('HH:mm:ss')
  const days = Math.round(to.diff(from, 'days').days)
  if (precision === 'day' || (isSameClock && days > 0)) return { days }
  return undefined
}

/**
 * The period before (-1) or after (1) a period, of the same length, in the
 * display time zone: whole months move by months, whole days by days.
 */
export function stepPeriod(period: Period, direction: 1 | -1): Period {
  const [start, end] = period
  const step = getCalendarStep(period)
  const duration = step
    ? { months: 0, days: 0, ...step }
    : { milliseconds: end.getTime() - start.getTime() }
  const isWholeDays = getPeriodPrecision(start, end) !== 'time'
  const move = (date: Date) => {
    const from = toDisplayDateTime(date)
    const moved = direction > 0 ? from.plus(duration) : from.minus(duration)
    // Not every day starts at 00:00, in a zone that changes its clock then
    return (isWholeDays ? moved.startOf('day') : moved).toJSDate()
  }
  return [move(start), move(end)]
}

export type TypedTimeError = 'incomplete' | 'skipped'

/**
 * Reads a typed `yyyy-MM-ddTHH:mm` in the display time zone. A time that is
 * there twice, when the clock goes back, is the first for a start and the last
 * for an end, so the period has both.
 */
export function readTypedTime(
  text: string | null,
  side: 'start' | 'end',
): { date?: Date; error?: TypedTimeError } {
  // A year of less than four digits is not typed in full
  if (!text || !/^[1-9]\d{3}-/.test(text)) return { error: 'incomplete' }
  const zone = getDisplayTimeZone() ?? SYSTEM_TIME_ZONE
  const dateTime = DateTime.fromISO(text, { zone })
  if (!dateTime.isValid) return { error: 'incomplete' }
  if (toDisplayDateTimeInputValue(dateTime.toJSDate()) !== text) {
    return { error: 'skipped' }
  }
  const times = dateTime.getPossibleOffsets().map(Number)
  const time = side === 'start' ? Math.min(...times) : Math.max(...times)
  return { date: new Date(time) }
}
