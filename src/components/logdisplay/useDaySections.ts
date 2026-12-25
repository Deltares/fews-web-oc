import { computed, toValue, type MaybeRefOrGetter } from 'vue'
import { DateTime } from 'luxon'
import { useI18n } from 'vue-i18n'
import type { UiScrollSection } from '@/components/ui/scroll-marks'
import type { VirtualScrollItem } from '@/services/useLogDisplayLogs'
import { useDayLabel } from './useDayLabel'

/** When not all days fit: the first of a month, then Mondays, then others */
function priorityOf(date: string): number {
  const { day, weekday } = DateTime.fromISO(date)
  if (day === 1) return 2
  return weekday === 1 ? 1 : 0
}

/** The days in a list of logs, for UiScrollMarks: its date separators */
export function useDaySections(
  items: MaybeRefOrGetter<readonly VirtualScrollItem[]>,
) {
  const { t } = useI18n()
  const { weekdayLabel } = useDayLabel()

  return computed<UiScrollSection[]>(() => {
    const days: { date: string; index: number; count: number }[] = []
    toValue(items).forEach((item, index) => {
      if (item.type === 'dateSeparator') {
        days.push({ date: item.date, index, count: 0 })
        return
      }
      const day = days.at(-1)
      if (day) day.count += item.logs.length
    })
    return days.map(({ date, index, count }) => ({
      id: date,
      index,
      label: weekdayLabel(date),
      detail: t('logDisplay.logCount', { count }, count),
      priority: priorityOf(date),
    }))
  })
}
