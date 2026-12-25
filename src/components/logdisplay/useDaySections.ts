import { computed, toValue, type MaybeRefOrGetter } from 'vue'
import { DateTime } from 'luxon'
import type { UiScrollSection } from '@/components/ui/scroll-index'
import { getDisplayTimeZone } from '@/lib/date/timeZone'
import { useDisplayDateFormat } from '@/services/useDisplayDateFormat'
import type { VirtualScrollItem } from '@/services/useLogDisplayLogs'

/** The days in a list of logs, for a UiScrollIndex: its date separators */
export function useDaySections(
  items: MaybeRefOrGetter<readonly VirtualScrollItem[]>,
) {
  const { d } = useDisplayDateFormat()

  return computed<UiScrollSection[]>(() =>
    toValue(items).flatMap((item, index) => {
      if (item.type !== 'dateSeparator') return []
      const day = DateTime.fromISO(item.date, {
        zone: getDisplayTimeZone(),
      }).toMillis()
      return {
        index,
        label: d(day, 'weekdayDate'),
        shortLabel: d(day, 'day'),
      }
    }),
  )
}
