import { computed, toValue, type MaybeRefOrGetter } from 'vue'
import type { UiScrollSection } from '@/components/ui/scroll-marks'
import type { VirtualScrollItem } from '@/services/useLogDisplayLogs'
import { useDayLabel } from './useDayLabel'

/** The days in a list of logs, for UiScrollMarks: its date separators */
export function useDaySections(
  items: MaybeRefOrGetter<readonly VirtualScrollItem[]>,
) {
  const dayLabel = useDayLabel()

  return computed<UiScrollSection[]>(() =>
    toValue(items).flatMap((item, index) =>
      item.type === 'dateSeparator'
        ? [{ index, label: dayLabel(item.date) }]
        : [],
    ),
  )
}
