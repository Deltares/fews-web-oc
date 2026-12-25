import { toValue, watch, type MaybeRefOrGetter, type Ref } from 'vue'
import { findNearestDateIndex } from '@/lib/utils/dates'
import { systemTimeAuthority } from '@/services/system-time'

interface ReportMapTimeOptions {
  /** The times that the layer of the map has */
  times: MaybeRefOrGetter<Date[] | undefined>
  /** The time of the report the map is for */
  reportTime: MaybeRefOrGetter<Date | undefined>
  selectedDate: Ref<Date | undefined>
  doFollowNow: Ref<boolean>
}

/**
 * The time of a map for a report: it starts at the time of the report, or the
 * nearest time that the layer has, and does not follow the current time.
 * A report without a time takes the time nearest to now. The map stays at
 * the time that the user chooses, also when the times of the layer change.
 */
export function useReportMapTime({
  times,
  reportTime,
  selectedDate,
  doFollowNow,
}: ReportMapTimeOptions) {
  doFollowNow.value = false

  let chosenDate: Date | undefined
  let isOwnChange = false
  watch(
    selectedDate,
    (date, formerDate) => {
      if (isOwnChange || !date) return
      if (date.getTime() !== formerDate?.getTime()) chosenDate = date
    },
    { flush: 'sync' },
  )

  watch(
    [() => toValue(times), () => toValue(reportTime)],
    ([dates, reportDate]) => {
      if (!dates?.length || doFollowNow.value) return
      const wantedDate = chosenDate ?? reportDate ?? systemTimeAuthority.now()
      isOwnChange = true
      selectedDate.value = dates[findNearestDateIndex(dates, wantedDate)]
      isOwnChange = false
    },
    { immediate: true },
  )
}
