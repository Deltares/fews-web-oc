import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { toDisplayDateTime } from '@/lib/date/timeZone'
import { useDisplayDateFormat } from '@/services/useDisplayDateFormat'
import { useSystemTimeStore } from '@/stores/systemTime'

/** A larger difference with the clock of this computer is told to the user */
export const MAX_CLOCK_DIFFERENCE_MS = 5 * 60_000

/**
 * The system time for the app bar, dashes until FEWS has answered, and the
 * short name of its time zone, e.g. CET. With the date when FEWS runs at
 * another time than this computer, e.g. in a replay.
 */
export function useSystemTimeLabel() {
  const { d } = useDisplayDateFormat()
  const { t, locale } = useI18n()
  const store = useSystemTimeStore()

  const isOtherTime = computed(
    () =>
      store.hasServerTime &&
      Math.abs(store.systemTime.getTime() - Date.now()) >
        MAX_CLOCK_DIFFERENCE_MS,
  )
  const label = computed(() => {
    if (!store.hasServerTime) return '--:--'
    return d(store.systemTime, isOtherTime.value ? 'dateTime' : 'time')
  })
  const timeZone = computed(() =>
    store.hasServerTime
      ? (toDisplayDateTime(store.systemTime).setLocale(locale.value)
          .offsetNameShort ?? undefined)
      : undefined,
  )

  /** The time runs on after a failed synchronisation; this says since when */
  const syncWarning = computed(() => {
    if (store.syncError === undefined) return undefined
    const since = store.lastSyncedSystemTime
    if (!since) return t('timeControl.syncFailed')
    const isSameDay = toDisplayDateTime(since).hasSame(
      toDisplayDateTime(store.systemTime),
      'day',
    )
    return t('timeControl.notSyncedSince', {
      time: d(since, isSameDay ? 'time' : 'shortDateTime'),
    })
  })

  return { label, timeZone, isOtherTime, syncWarning }
}
