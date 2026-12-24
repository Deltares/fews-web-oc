import {
  PiWebserviceProvider,
  type ExportStatus,
  type ImportStatus,
} from '@deltares/fews-pi-requests'
import { defineStore } from 'pinia'
import { computed, reactive, ref } from 'vue'

import type {
  ImportExportStatusItem,
  StatusSource,
} from '@/components/systemmonitor/statusTypes'
import { createTransformRequestFn } from '@/lib/requests/transformRequest'
import { configManager } from '@/services/application-config'
import { useSeenFailures } from '@/services/useSeenFailures'
import { createSharedPoller } from '@/services/useSharedPolling'

export function normalizeStatuses(
  items: (ImportStatus | ExportStatus)[],
  statusType: StatusSource,
): ImportExportStatusItem[] {
  return items.map((item) => ({
    ...item,
    statusType,
  }))
}

export function statusItemKey(item: ImportExportStatusItem): string {
  return [item.statusType, item.mcId, item.dataFeed, item.directory].join('|')
}

/**
 * Import and export status, shared by the side panel buttons, the side panel
 * and the system monitor.
 */
export const useImportExportStatusStore = defineStore(
  'importExportStatus',
  () => {
    const items = reactive<Record<StatusSource, ImportExportStatusItem[]>>({
      import: [],
      export: [],
    })
    /** Since when requests fail; undefined while they succeed. */
    const unavailableSince = reactive<Partial<Record<StatusSource, number>>>({})
    const loaded = ref(false)
    const requested = new Map<object, StatusSource[]>()
    const attempted = new Set<StatusSource>()
    const seen = useSeenFailures('import-export')

    async function request(source: StatusSource) {
      const provider = new PiWebserviceProvider(
        configManager.get('VITE_FEWS_WEBSERVICES_URL'),
        { transformRequestFn: createTransformRequestFn() },
      )
      if (source === 'import') {
        return (await provider.getImportStatus()).importStatus ?? []
      }
      return (await provider.getExportStatus()).exportStatus ?? []
    }

    async function loadSource(source: StatusSource): Promise<void> {
      attempted.add(source)
      try {
        items[source] = normalizeStatuses(await request(source), source)
        delete unavailableSince[source]
        seen.forgetRecovered(failedKeys([source]), `${source}|`)
      } catch (error) {
        // The last list stays
        unavailableSince[source] ??= Date.now()
        console.warn(error)
      }
    }

    const poller = createSharedPoller(async () => {
      const sources = new Set([...requested.values()].flat())
      await Promise.all([...sources].map(loadSource))
      loaded.value = true
    })

    function subscribe(sources: StatusSource[], intervalMs: number) {
      const subscriber = {}
      requested.set(subscriber, sources)
      // Recent data is no use for a source that was never requested
      if (sources.some((source) => !attempted.has(source))) poller.invalidate()
      const unsubscribe = poller.subscribe(intervalMs)
      return () => {
        requested.delete(subscriber)
        unsubscribe()
      }
    }

    const statusItems = computed(() => [...items.import, ...items.export])

    function failedKeys(sources: StatusSource[]): string[] {
      return sources.flatMap((source) =>
        items[source]
          .filter((item) => item.filesFailedCount > 0)
          .map(statusItemKey),
      )
    }

    return {
      statusItems,
      items,
      unavailableSince,
      loaded,
      subscribe,
      failedKeys,
      allSeen: (keys: string[]) => seen.allSeen(keys),
      markSeen: (keys: string[]) => seen.markSeen(keys),
    }
  },
)
