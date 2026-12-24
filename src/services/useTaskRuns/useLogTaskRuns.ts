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
    Array.from(
      new Set(logMessages.value.map((log) => log.taskRunId)),
    ).toSorted(),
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

  // Reloading the logs also refreshes the task runs. Changed IDs are fetched
  // already, so only request a refresh when they are the same as before.
  let idsBeforeLoad = taskRunIds.value.join()
  watch(isLoadingLogs, (isLoading) => {
    if (isLoading) {
      idsBeforeLoad = taskRunIds.value.join()
    } else if (idsBeforeLoad === taskRunIds.value.join()) {
      requestRefresh()
    }
  })

  return { taskRuns }
}
