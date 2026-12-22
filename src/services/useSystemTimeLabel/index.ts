import { computed } from 'vue'
import { useDisplayDateFormat } from '@/services/useDisplayDateFormat'
import { useSystemTimeStore } from '@/stores/systemTime'

/** The system time for the app bar, dashes until it is synced */
export function useSystemTimeLabel() {
  const { d } = useDisplayDateFormat()
  const store = useSystemTimeStore()
  const isSynced = computed(
    () => store.lastSyncedAt !== undefined && store.syncError === undefined,
  )
  const label = computed(() =>
    isSynced.value ? d(store.systemTime, 'time') : '--:--',
  )
  return { isSynced, label }
}
