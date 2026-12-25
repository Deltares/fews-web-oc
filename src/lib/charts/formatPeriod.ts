import { toDisplayDateTime, toDisplayLocaleString } from '@/lib/date/timeZone'
import { i18n } from '@/plugins/i18n'

const FULL_DATE: Intl.DateTimeFormatOptions = {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
}
const DATE_TIME: Intl.DateTimeFormatOptions = {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
}
const TWO_DAYS = 2 * 24 * 60 * 60 * 1000

/**
 * The two ends of a period of whole days, for a sentence such as
 * "from 3 to 22 May 2026". Short periods get times as well.
 */
export function formatPeriodEnds(start: Date, end: Date) {
  const format = (date: Date, options: Intl.DateTimeFormatOptions) =>
    toDisplayLocaleString(date, options)

  if (end.getTime() - start.getTime() < TWO_DAYS) {
    const options = { ...DATE_TIME, year: 'numeric' as const }
    return { start: format(start, options), end: format(end, options) }
  }

  const first = toDisplayDateTime(start)
  const last = toDisplayDateTime(end)
  let startOptions: Intl.DateTimeFormatOptions = FULL_DATE
  if (first.year === last.year) {
    // Only English that names the day first can leave out the month of the
    // first day: "3 to 22 May", but not "3 to May 22"
    const dayOnly =
      first.month === last.month &&
      i18n.global.locale.value.startsWith('en') &&
      format(end, FULL_DATE).startsWith(String(last.day))
    startOptions = dayOnly
      ? { day: 'numeric' }
      : { day: 'numeric', month: 'long' }
  }
  return { start: format(start, startOptions), end: format(end, FULL_DATE) }
}

/** A visible range with times, e.g. "24 Dec, 00:00 – 25 Dec, 18:00" */
export function formatVisiblePeriod(start: Date, end: Date): string {
  const sameYear = toDisplayDateTime(start).year === toDisplayDateTime(end).year
  const options = sameYear
    ? DATE_TIME
    : { ...DATE_TIME, year: 'numeric' as const }
  return `${toDisplayLocaleString(start, options)} – ${toDisplayLocaleString(end, options)}`
}
