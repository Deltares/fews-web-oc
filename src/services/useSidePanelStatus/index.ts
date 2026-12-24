import { computed, onScopeDispose, toValue, watch } from 'vue'
import type { ComputedRef, MaybeRefOrGetter } from 'vue'
import { useI18n } from 'vue-i18n'

import type { StatusSource } from '@/components/systemmonitor/statusTypes'
import type { SidePanelType } from '@/lib/sidepanel'
import { useConfigStore } from '@/stores/config'
import { useFailedTasksStore } from '@/stores/failedTasks'
import { useImportExportStatusStore } from '@/stores/importExportStatus'
import type { RequestFailure } from '@/services/useSharedPolling/requestFailure'
import { useUnavailableText } from './unavailableText'

const POLL_INTERVAL_MS = 60_000

export interface SidePanelStatus {
  /** Number of failures */
  count: number
  /** All failures have been seen */
  quiet: boolean
  /** Set while the status cannot be requested */
  unavailable: boolean
  /** What the marks on the button mean, for screen readers */
  description?: string
}

/** The import and export status that the FEWS configuration enables. */
function useConfiguredSources(): ComputedRef<StatusSource[]> {
  const configStore = useConfigStore()
  return computed(() => {
    const sidePanel = configStore.general.sidePanel
    const sources: StatusSource[] = []
    if (sidePanel?.importStatus?.enabled) sources.push('import')
    if (sidePanel?.exportStatus?.enabled) sources.push('export')
    return sources
  })
}

/**
 * Keeps the status of the side panels up to date in the background, for the
 * marks on their buttons.
 *
 * @param panels the side panels that have a button
 * @returns the status of a side panel, undefined for a panel without one
 */
export function useSidePanelStatus(panels: MaybeRefOrGetter<SidePanelType[]>) {
  const { t } = useI18n()
  const importExport = useImportExportStatusStore()
  const tasks = useFailedTasksStore()
  const sources = useConfiguredSources()
  const unavailableText = useUnavailableText()

  const hasImportExport = () =>
    toValue(panels).some(
      (type) => type === 'importStatus' || type === 'exportStatus',
    )
  const hasTasks = () => toValue(panels).includes('taskOverview')

  let unsubscribeImportExport: (() => void) | undefined
  let unsubscribeTasks: (() => void) | undefined

  watch(
    () => (hasImportExport() ? sources.value.join() : ''),
    (joined) => {
      unsubscribeImportExport?.()
      unsubscribeImportExport = joined
        ? importExport.subscribe(sources.value, POLL_INTERVAL_MS)
        : undefined
    },
    { immediate: true },
  )
  watch(
    hasTasks,
    (withTasks) => {
      unsubscribeTasks?.()
      unsubscribeTasks = withTasks
        ? tasks.subscribe(POLL_INTERVAL_MS)
        : undefined
    },
    { immediate: true },
  )
  onScopeDispose(() => {
    unsubscribeImportExport?.()
    unsubscribeTasks?.()
  })

  function importExportStatus(): SidePanelStatus {
    const keys = importExport.failedKeys(sources.value)
    const [imports, exports] = (['import', 'export'] as const).map((source) =>
      sources.value.includes(source)
        ? importExport.failedKeys([source]).length
        : 0,
    )
    const parts = []
    if (imports) parts.push(t('status.failedImports', imports))
    if (exports) parts.push(t('status.failedExports', exports))
    const unavailable = sources.value.flatMap((source) =>
      unavailableText(source, buttonSince(importExport.failures[source])),
    )
    return {
      count: keys.length,
      quiet: importExport.allSeen(keys),
      unavailable: unavailable.length > 0,
      description: describe(
        parts.length
          ? t('status.withFailedFiles', {
              items: parts.join(` ${t('status.and')} `),
            })
          : undefined,
        ...unavailable,
      ),
    }
  }

  function taskStatus(): SidePanelStatus {
    const count = tasks.failedRuns.length
    const unavailable = unavailableText('task', buttonSince(tasks.failure))
    return {
      count,
      quiet: tasks.allSeen(),
      unavailable: unavailable.length > 0,
      description: describe(
        count ? t('status.failedTasks', count) : undefined,
        ...unavailable,
      ),
    }
  }

  // A button does not warn about what is not there for this user, nor about
  // a login that may just have to be renewed. The panel says both.
  function buttonSince(failure: RequestFailure | undefined) {
    return failure?.refused || failure?.pending ? undefined : failure?.since
  }

  function describe(...parts: (string | undefined)[]): string | undefined {
    return parts.filter(Boolean).join('. ') || undefined
  }

  return function statusOf(type: SidePanelType): SidePanelStatus | undefined {
    if (type === 'importStatus' || type === 'exportStatus') {
      return importExportStatus()
    }
    if (type === 'taskOverview') return taskStatus()
  }
}
