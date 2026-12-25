import { DateTime } from 'luxon'
import { toDisplayDateTime } from '@/lib/date/timeZone'
import { useDisplayDateFormat } from '@/services/useDisplayDateFormat'

/** The text for a day in the display time zone, given as yyyy-MM-dd */
export function useDayLabel() {
  const { d } = useDisplayDateFormat()

  return (date: string): string => {
    const today = toDisplayDateTime(Date.now())
    if (date === today.toISODate()) return 'Today'
    if (date === today.minus({ days: 1 }).toISODate()) return 'Yesterday'
    return d(
      DateTime.fromISO(date, { zone: today.zone }).toMillis(),
      'mediumDate',
    )
  }
}
