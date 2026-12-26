import { i18n } from '@/plugins/i18n'
import {
  displayDateFormats,
  getDateFormatter,
  type DisplayDateFormat,
} from './formats'
import { getDisplayTimeZone } from './timeZone'

export function formatDisplayDate(
  value: Date | number | string | null | undefined,
  key: DisplayDateFormat,
  locale = i18n.global.locale.value,
): string {
  if (value == null) return '—'
  const date = typeof value === 'string' ? new Date(value) : value
  if (!Number.isFinite(Number(date))) return 'Invalid Date'
  return getDateFormatter(
    displayDateFormats[key],
    locale,
    getDisplayTimeZone(),
  ).format(date)
}

/**
 * Like `formatDisplayDate`, for text from a server: what cannot be read as a
 * date is shown as it is, which says more than "Invalid Date".
 */
export function formatDisplayDateOrText(
  value: string | null | undefined,
  key: DisplayDateFormat,
): string {
  if (!value || Number.isNaN(Date.parse(value))) return value ?? ''
  return formatDisplayDate(value, key)
}

/**
 * Splits a date with time zone into its date, time and time zone, so that
 * narrow places can give up one part before another. Joined they are the same
 * as `formatDisplayDate` with that format.
 */
export function formatDisplayDateParts(
  value: Date,
  key: 'dateTimeZone' | 'dateTimeSecondsZone',
  locale = i18n.global.locale.value,
): { date: string; shortDate: string; time: string; zone: string } {
  if (!Number.isFinite(value.getTime())) {
    return { date: '', shortDate: '', time: 'Invalid Date', zone: '' }
  }
  const parts = getDateFormatter(
    displayDateFormats[key],
    locale,
    getDisplayTimeZone(),
  ).formatToParts(value)
  const timeStart = parts.findIndex((part) => part.type === 'hour')
  // The space before the zone belongs to the zone
  const zoneStart = parts.findIndex((part) => part.type === 'timeZoneName') - 1
  const join = (start: number, end?: number) =>
    parts
      .slice(start, end)
      .map((part) => part.value)
      .join('')
  // The year goes with what separates it from the part before it
  const yearAt = parts.findIndex((part) => part.type === 'year')
  return {
    date: join(0, timeStart),
    shortDate: join(0, yearAt - 1) + join(yearAt + 1, timeStart),
    time: join(timeStart, zoneStart),
    zone: join(zoneStart),
  }
}
