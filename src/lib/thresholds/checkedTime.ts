import { toDisplayDateTime } from '@/lib/date/timeZone'
import { formatDisplayDateParts } from '@/lib/date/formatDisplayDate'
import { systemTimeAuthority } from '@/services/system-time'

/**
 * The time of an answer, taken from the clock of this computer, as FEWS time
 * with its time zone, with the date when it is not today
 */
export function toCheckedTime(date: Date | undefined): string {
  if (!date) return ''
  const checked = systemTimeAuthority.fromClientTime(date)
  const today = toDisplayDateTime(systemTimeAuthority.now()).hasSame(
    toDisplayDateTime(checked),
    'day',
  )
  const parts = formatDisplayDateParts(checked, 'dateTimeZone')
  return `${today ? '' : parts.date}${parts.time}${parts.zone}`
}
