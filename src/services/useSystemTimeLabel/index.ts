import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { toDisplayDateTime } from '@/lib/date/timeZone'
import { useDisplayDateFormat } from '@/services/useDisplayDateFormat'
import { useSystemTimeStore } from '@/stores/systemTime'

/**
 * The system time for the app bar, dashes until it is synced, and the short
 * name of its time zone, e.g. CET
 */
export function useSystemTimeLabel() {
  const { d } = useDisplayDateFormat()
  const { locale } = useI18n()
  const store = useSystemTimeStore()
  const isSynced = computed(
    () => store.lastSyncedAt !== undefined && store.syncError === undefined,
  )
  const label = computed(() =>
    isSynced.value ? d(store.systemTime, 'time') : '--:--',
  )
  const timeZone = computed(() =>
    isSynced.value
      ? (toDisplayDateTime(store.systemTime).setLocale(locale.value)
          .offsetNameShort ?? undefined)
      : undefined,
  )
  return { isSynced, label, timeZone }
}
