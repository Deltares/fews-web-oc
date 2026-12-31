import { DateTime } from 'luxon'
import { useI18n } from 'vue-i18n'
import { toDisplayDateTime } from '@/lib/date/timeZone'
import { useDisplayDateFormat } from '@/services/useDisplayDateFormat'
import { systemTimeAuthority } from '@/services/system-time'

function relativeDayKey(date: string, today: DateTime): string | undefined {
  if (date === today.toISODate()) return 'logDisplay.today'
  if (date === today.minus({ days: 1 }).toISODate())
    return 'logDisplay.yesterday'
}

/** The texts for a day in the display time zone, given as yyyy-MM-dd */
export function useDayLabel() {
  const { d } = useDisplayDateFormat()
  const { t } = useI18n()

  function relativeDay(date: string, today: DateTime): string | undefined {
    const key = relativeDayKey(date, today)
    return key && t(key)
  }

  /** Today, Yesterday or 12 Jan 2026 */
  function dayLabel(date: string): string {
    const today = toDisplayDateTime(systemTimeAuthority.now())
    const day = DateTime.fromISO(date, { zone: today.zone })
    return relativeDay(date, today) ?? d(day.toMillis(), 'mediumDate')
  }

  /** Today, Yesterday or Mon 12 Jan, with the year if it is another one */
  function weekdayLabel(date: string): string {
    const today = toDisplayDateTime(systemTimeAuthority.now())
    const day = DateTime.fromISO(date, { zone: today.zone })
    const format = day.year === today.year ? 'weekdayDay' : 'weekdayDate'
    return relativeDay(date, today) ?? d(day.toMillis(), format)
  }

  return { dayLabel, weekdayLabel }
}
