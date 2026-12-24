import { computed, type Ref, shallowRef, watch } from 'vue'

import type { LogMessage } from '@/lib/log'
import type { TaskRun } from '@/lib/taskruns'
import { useTaskRuns } from '.'

/** The task runs belonging to the log messages of a log display. */
export function useLogTaskRuns(
  logMessages: Readonly<Ref<LogMessage[]>>,
  isLoadingLogs: Readonly<Ref<boolean>>,
) {
  // Sorted, such that reordered logs do not change the filter.
  const taskRunIds = computed(() =>
    Array.from(new Set(logMessages.value.map((log) => log.taskRunId))).toSorted(
      (a, b) => a.localeCompare(b),
    ),
  )

  const {
    taskRuns: fetchedTaskRuns,
    hasLoaded,
    requestRefresh,
  } = useTaskRuns({
    filter: () =>
      taskRunIds.value.length > 0
        ? { taskRunIds: taskRunIds.value }
        : undefined,
    refresh: {
      policies: ['onSystemTick', 'onVisibilityResume', 'manual'],
    },
  })

  // Keep the previous task runs while loading, such that log rows do not lose
  // their title and status in the meantime.
  const taskRuns = shallowRef<TaskRun[]>([])
  watch(
    [taskRunIds, fetchedTaskRuns, hasLoaded],
    () => {
      if (taskRunIds.value.length === 0) {
        taskRuns.value = []
      } else if (hasLoaded.value) {
        taskRuns.value = fetchedTaskRuns.value
      }
    },
    { immediate: true },
  )

  // Reloading the logs also refreshes the task runs. A request that is already
  // pending for changed IDs is joined, and no IDs means no request.
  watch(isLoadingLogs, (isLoading) => {
    if (!isLoading) requestRefresh()
  })

  return { taskRuns }
}
