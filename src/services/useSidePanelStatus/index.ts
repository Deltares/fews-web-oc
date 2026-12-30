import { computed, onScopeDispose, toValue, watch } from 'vue'
import type { ComputedRef, MaybeRefOrGetter } from 'vue'
import { useI18n } from 'vue-i18n'

import type { StatusSource } from '@/components/systemmonitor/statusTypes'
import type { SidePanelType } from '@/lib/sidepanel'
import { useConfigStore } from '@/stores/config'
import { useFailedTasksStore } from '@/stores/failedTasks'
import { useImportExportStatusStore } from '@/stores/importExportStatus'
import { useTaskRunsStore } from '@/stores/taskRuns'
import type { RequestFailure } from '@/services/useSharedPolling/requestFailure'
import { useUnavailableText } from './unavailableText'

const POLL_INTERVAL_MS = 60_000

export interface SidePanelStatus {
  /** Number of failures, or of picked runs */
  count: number
  /** `primary` for a count of what is not a failure */
  color?: 'primary'
  /** All failures have been seen */
  quiet: boolean
  /** Set while the status cannot be requested */
  unavailable: boolean
  /** What the marks on the button mean, for screen readers */
  description?: string
}

/**
 * One status for several panels, such as those behind a menu button. Failures
 * go before picked runs, which are not added to them.
 */
export function combineStatuses(
  statuses: SidePanelStatus[],
): SidePanelStatus | undefined {
  if (!statuses.length) return
  const counted = statuses.filter((status) => status.count > 0)
  const failures = counted.filter((status) => !status.color)
  const shown = failures.length > 0 ? failures : counted
  return {
    count: shown.reduce((total, status) => total + status.count, 0),
    color: shown[0]?.color,
    quiet: shown.every((status) => status.quiet),
    unavailable: statuses.some((status) => status.unavailable),
    description:
      statuses.flatMap((status) => status.description ?? []).join('. ') ||
      undefined,
  }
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

// A button does not warn about what is not there for this user, nor about
// a login that may just have to be renewed. The panel says both.
function buttonSince(failure: RequestFailure | undefined) {
  return failure?.refused || failure?.pending ? undefined : failure?.since
}

function describe(...parts: (string | undefined)[]): string | undefined {
  return parts.filter(Boolean).join('. ') || undefined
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
  const taskRuns = useTaskRunsStore()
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

  // The picks stay while the panel is closed, so its button says there are
  function pickedRunsStatus(): SidePanelStatus {
    const count = taskRuns.pickedIds.length
    return {
      count,
      color: 'primary',
      quiet: false,
      unavailable: false,
      description: count ? t('status.pickedRuns', count) : undefined,
    }
  }

  return function statusOf(type: SidePanelType): SidePanelStatus | undefined {
    if (type === 'importStatus' || type === 'exportStatus') {
      return importExportStatus()
    }
    if (type === 'taskOverview') return taskStatus()
    if (type === 'nonCurrentData') return pickedRunsStatus()
  }
}
