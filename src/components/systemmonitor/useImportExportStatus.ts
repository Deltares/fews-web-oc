import { storeToRefs } from 'pinia'
import { onScopeDispose } from 'vue'

import { useImportExportStatusStore } from '@/stores/importExportStatus'
import type { StatusSource } from './statusTypes'

interface UseImportExportStatusOptions {
  pollIntervalMs: number
  sources?: StatusSource[]
}

export function useImportExportStatus(options: UseImportExportStatusOptions) {
  const store = useImportExportStatusStore()
  const { statusItems, loaded } = storeToRefs(store)
  let unsubscribe: (() => void) | undefined

  function startPolling() {
    unsubscribe ??= store.subscribe(
      options.sources ?? ['import', 'export'],
      options.pollIntervalMs,
    )
  }

  function stopPolling() {
    unsubscribe?.()
    unsubscribe = undefined
  }

  onScopeDispose(stopPolling)

  return {
    statusItems,
    loaded,
    startPolling,
    stopPolling,
  }
}
