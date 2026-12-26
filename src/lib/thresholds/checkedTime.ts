import { toDisplayDateTime } from '@/lib/date/timeZone'
import { formatDisplayDateParts } from '@/lib/date/formatDisplayDate'

/** The time of an answer with its time zone, with the date when it is not today */
export function toCheckedTime(date: Date | undefined): string {
  if (!date) return ''
  const today = toDisplayDateTime(Date.now()).hasSame(
    toDisplayDateTime(date),
    'day',
  )
  const parts = formatDisplayDateParts(date, 'dateTimeZone')
  return `${today ? '' : parts.date}${parts.time}${parts.zone}`
}
