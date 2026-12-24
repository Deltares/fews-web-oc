import { toDisplayDateTime } from '@/lib/date/timeZone'

export type EndedAtDateFormatKey = 'time' | 'shortDateTime'

/**
 * Formats the timestamp of a series' last valid point for `crossSectionSelect`:
 * time only when it falls on the same calendar day as the selected time in the
 * display time zone, otherwise with day and month.
 */
export function formatCrossSectionEndedAt(
  endedAt: number,
  selectedAt: number,
  format: (value: number, key: EndedAtDateFormatKey) => string,
): string {
  const sameDay = toDisplayDateTime(endedAt).hasSame(
    toDisplayDateTime(selectedAt),
    'day',
  )
  return format(endedAt, sameDay ? 'time' : 'shortDateTime')
}
