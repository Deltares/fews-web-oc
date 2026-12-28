import { DateTime, Duration, DurationLikeObject } from 'luxon'
import { toDisplayDateTime, toDisplayDateTimeInputValue } from './timeZone'
import { systemTimeAuthority } from '@/services/system-time'
import { formatDisplayDate, formatDisplayDateParts } from './formatDisplayDate'
import type { DisplayDateFormat } from './formats'

type DateInput = Date | string | number | undefined | null

/**
 * Converts a date to a string in the format 'YYYY-MM-DDTHH:MM:SS', in the
 * display time zone.
 * @param date - The date to convert.
 * @returns The date as a string in the format 'YYYY-MM-DDTHH:MM:SS'.
 */
export function toISOString(date: Date) {
  return toDisplayDateTimeInputValue(date, true)
}

/**
 * Gets the midpoint of two dates.
 * @param d1 - The first date.
 * @param d2 - The second date.
 * @returns The midpoint of the two dates.
 */
export function getMidpointOfDates(d1: Date, d2: Date) {
  return d1.getTime() > d2.getTime()
    ? new Date(d1.getTime() - (d1.getTime() - d2.getTime()) / 2)
    : new Date(d1.getTime() + (d2.getTime() - d1.getTime()) / 2)
}

/**
 * Gets the date with the given minutes offset.
 * @param date - The date.
 * @param minutesOffset - The minutes offset.
 * @returns The date with the given minutes offset.
 */
export function getDateWithMinutesOffset(date: Date, minutesOffset: number) {
  const result = new Date(date)
  result.setMinutes(result.getMinutes() + minutesOffset)
  return result
}

/**
 * Converts a FEWS PI date/time object to a Date object.
 *
 * @param fewsDatetime - The FEWS date/time object to convert.
 * @param timeZoneOffsetString - Timezone offset string to apply to the date.
 *   E.g., '+02:00' or 'Z'.
 * @returns The date/time as a Date object.
 */
export function convertFewsPiDateTimeToJsDate(
  fewsDatetime: { date: string; time: string },
  timeZoneOffsetString: string = 'Z',
): Date {
  return new Date(
    `${fewsDatetime.date}T${fewsDatetime.time}${timeZoneOffsetString}`,
  )
}

/**
 * Converts a JavaScript Date object to a FEWS PI date/time object.
 *
 * @param date - The JavaScript Date object to convert.
 * @returns An object with 'date' and 'time' properties in the format
 *  expected by FEWS PI.
 */
export function convertJsDateToFewsPiDateTime(date: Date): {
  date: string
  time: string
} {
  const isoString = date.toISOString()
  const datePart = isoString.slice(0, 10) // 'YYYY-MM-DD'
  const timePart = isoString.slice(11, 19) // 'HH:mm:ss'
  return {
    date: datePart,
    time: timePart,
  }
}

/**
 * Converts a date to a string suitable for use as a FEWS PI query parameter.
 *
 * FEWS PI accepts dates in the format 'YYYY-MM-DDTHH:MM:SSZ', almost an ISO8601
 * string, but it does not accept milliseconds.
 *
 * @param date date to convert.
 * @returns string suitable for use as a FEWS PI query parameter.
 */
export function convertJSDateToFewsPiParameter(date: Date): string {
  return date.toISOString().replace(/\.\d{3}Z$/, 'Z')
}
export function convertTimestampToFewsPiParameter(timestamp: number): string {
  return convertJSDateToFewsPiParameter(new Date(timestamp))
}

export function toHumanReadableDate(date: DateInput): string {
  return formatDisplayDate(date, 'date')
}

export function toHumanReadableDateTime(date: DateInput): string {
  return formatDisplayDate(date, 'dateTimeSeconds')
}

export function toHumanReadableTime(date: DateInput): string {
  return formatDisplayDate(date, 'time')
}

/** For narrow lists: without the year, unless it is not the current year. */
export function toShortHumanReadableDate(date: DateInput): string {
  if (date == null) return formatDisplayDate(date, 'shortDateTime')
  const year = toDisplayDateTime(new Date(date)).year
  const currentYear = toDisplayDateTime(systemTimeAuthority.now()).year
  return formatDisplayDate(
    date,
    year === currentYear ? 'shortDateTime' : 'dateTime',
  )
}

export function toDateRangeString(
  startDate: DateInput,
  endDate: DateInput,
): string {
  return `${toHumanReadableDateTime(startDate)} → ${toHumanReadableDateTime(endDate)}`
}

/** Without seconds; the zone is said once, unless the clock changes between */
export function toZonedDateRangeString(
  startDate: DateInput,
  endDate: DateInput,
): string {
  const [start, end] = [startDate, endDate].map((date) => {
    const parsed = new Date(date ?? Number.NaN)
    return Number.isNaN(parsed.getTime())
      ? { date: '', time: formatDisplayDate(date, 'dateTimeZone'), zone: '' }
      : formatDisplayDateParts(parsed, 'dateTimeZone')
  })
  const startZone = start.zone === end.zone ? '' : start.zone
  return `${start.date}${start.time}${startZone} → ${end.date}${end.time}${end.zone}`
}

/**
 * Calculates the absolute difference between two dates and returns it
 * as a human-readable string using the two largest time units.
 *
 * For example, a difference of 18 days and 3 hours will be represented as "2w 4d".
 *
 * @param startDate - The starting date (can be a Date object, timestamp, or date string)
 * @param endDate - The ending date (can be a Date object, timestamp, or date string)
 * @param options - Optional settings:
 *   - excludeSeconds: If true, seconds will not be included in the output
 *   - relativeFormat: If true, formats the result as a relative time string (e.g. "in 2w 4d" or "2w 4d ago")
 * @returns A human-readable string representing the absolute time difference,
 *          or "—" if either date is invalid or missing
 */
export function toDateAbsDifferenceString(
  startDate: DateInput,
  endDate: DateInput,
  options?: { excludeSeconds?: boolean; relativeFormat?: boolean },
): string {
  if (
    startDate === undefined ||
    startDate === null ||
    endDate === undefined ||
    endDate === null
  ) {
    return '—'
  }
  const startDateObj = new Date(startDate)
  const endDateObj = new Date(endDate)

  const duration = Math.abs(endDateObj.getTime() - startDateObj.getTime())
  const seconds = Math.floor(duration / 1000)
  const minutes = Math.floor(seconds / 60)
  const hours = Math.floor(minutes / 60)
  const days = Math.floor(hours / 24)
  const weeks = Math.floor(days / 7)

  const differenceString = [
    weeks ? `${weeks}w` : '',
    days % 7 ? `${days % 7}d` : '',
    hours % 24 ? `${hours % 24}h` : '',
    minutes % 60 ? `${minutes % 60}m` : '',
    !options?.excludeSeconds && seconds % 60 ? `${seconds % 60}s` : '',
  ]
    .filter(Boolean)
    .slice(0, 2)
    .join(' ')

  const result = differenceString || '0s'

  if (options?.relativeFormat) {
    return endDateObj.getTime() - startDateObj.getTime() < 0
      ? `${result} ago`
      : `in ${result}`
  }
  return result
}

export function toDateSpanString(startDate: DateInput, endDate: DateInput) {
  return `${toDateRangeString(startDate, endDate)} (${toDateAbsDifferenceString(startDate, endDate)})`
}

export function toDateArray(period: string): Date[] {
  // Split the period string into start, end, and interval parts
  const [start, end, interval] = period.split('/')

  // Parse dates using JavaScript Date
  const startDate = new Date(start)
  const endDate = new Date(end)

  // Parse interval duration using Luxon
  const intervalDuration = Duration.fromISO(interval)

  // Convert Luxon duration to milliseconds
  const intervalMs = intervalDuration.as('milliseconds')

  // Generate array of datetimes
  const result = []
  let currentDate = new Date(startDate)

  while (currentDate <= endDate) {
    result.push(currentDate)

    // Add interval using milliseconds
    currentDate = new Date(currentDate.getTime() + intervalMs)
  }

  return result
}

/** Days, weeks, months and years are counted in the display time zone */
export function addDuration(date: Date, duration: DurationLikeObject) {
  return toDisplayDateTime(date).plus(Duration.fromObject(duration)).toJSDate()
}

export function isInDatesRange(
  date: Date | undefined,
  dates: Date[] | undefined,
): boolean {
  if (!date || !dates || dates.length < 2) {
    return false
  }
  const [start, end] = [dates[0], dates[dates.length - 1]] // NOSONAR(S7755)
  return date >= start && date <= end
}

/**
 * Generates a timestamp string in the format 'YYYYMMDDHHmmss' for use in filenames.
 * @returns A timestamp string representing the current date and time.
 */
export function getFilenameTimestamp() {
  // The name of a download says when the user made it
  // oxlint-disable-next-line weboc/no-computer-clock -- not a time of the data
  return DateTime.now().toFormat('yyyyMMddHHmmss')
}

/** Calendar units from finest to coarsest. */
export const dateBoundaryUnits = [
  'second',
  'minute',
  'hour',
  'day',
  'month',
  'year',
] as const

export type DateBoundaryUnit = (typeof dateBoundaryUnits)[number]

/**
 * Returns the coarsest calendar unit at which a date is aligned, e.g. 'day'
 * for midnight and 'month' for midnight on the first of a month, in the
 * display time zone.
 * @param date - The date to check.
 * @returns The coarsest unit the date is a boundary of.
 */
export function getDateBoundaryUnit(date: Date): DateBoundaryUnit {
  const dateTime = toDisplayDateTime(date)
  if (dateTime.millisecond !== 0 || dateTime.second !== 0) return 'second'
  if (dateTime.minute !== 0) return 'minute'
  if (dateTime.hour !== 0) return 'hour'
  if (dateTime.day !== 1) return 'day'
  if (dateTime.month !== 1) return 'month'
  return 'year'
}

const multiScaleFormats: Record<DateBoundaryUnit, DisplayDateFormat> = {
  second: 'timeSeconds',
  minute: 'time',
  hour: 'time',
  day: 'day',
  month: 'month',
  year: 'year',
}

/**
 * Formats a date like the d3 multi-scale time format: only the coarsest unit
 * at which the boundary date is aligned is shown, so e.g. midnight shows the
 * day and other hours show the time, in the display time zone.
 * @param date - The date to format.
 * @param boundary - The date that determines the unit, e.g. a d3 tick.
 * @param locale - The locale to format with, defaults to the app locale.
 * @returns The formatted date.
 */
export function toMultiScaleDateLabel(
  date: Date,
  boundary: Date = date,
  locale?: string,
): string {
  return formatDisplayDate(
    date,
    multiScaleFormats[getDateBoundaryUnit(boundary)],
    locale,
  )
}
