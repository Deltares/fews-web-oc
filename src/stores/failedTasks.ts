import {
  DocumentFormat,
  PiWebserviceProvider,
  TaskStatus as TaskStatusId,
} from '@deltares/fews-pi-requests'
import { defineStore } from 'pinia'
import { computed, ref, shallowRef } from 'vue'

import { convertTimestampToFewsPiParameter } from '@/lib/date'
import { createTransformRequestFn } from '@/lib/requests/transformRequest'
import {
  convertFewsPiTaskRunToTaskRun,
  filterKnownTaskStatus,
  getTaskStatusCategory,
  type TaskRun,
  TaskStatusCategory,
} from '@/lib/taskruns'
import { configManager } from '@/services/application-config'
import { systemTimeAuthority } from '@/services/system-time'
import { useSeenFailures } from '@/services/useSeenFailures'
import { createSharedPoller } from '@/services/useSharedPolling'
import { useAvailableWorkflowsStore } from './availableWorkflows'

/** The period of the task overview when it opens. */
export const FAILED_TASKS_PERIOD_HOURS = 24

function periodStart(): number {
  return (
    systemTimeAuthority.now().getTime() -
    FAILED_TASKS_PERIOD_HOURS * 60 * 60 * 1000
  )
}

/** The tasks of the last day that failed. */
export const useFailedTasksStore = defineStore('failedTasks', () => {
  const failedRuns = shallowRef<TaskRun[]>([])
  const unavailableSince = ref<number>()
  const seen = useSeenFailures('tasks')

  function apply(taskRuns: TaskRun[]): void {
    const start = periodStart()
    failedRuns.value = taskRuns.filter(
      (run) =>
        getTaskStatusCategory(run.status) === TaskStatusCategory.Failed &&
        (run.dispatchTimestamp ?? start) >= start,
    )
    unavailableSince.value = undefined
    seen.forgetRecovered(failedRuns.value.map((run) => run.taskRunId))
  }

  function fail(): void {
    // The last list stays
    unavailableSince.value ??= Date.now()
  }

  const poller = createSharedPoller(async () => {
    const provider = new PiWebserviceProvider(
      configManager.get('VITE_FEWS_WEBSERVICES_URL'),
      { transformRequestFn: createTransformRequestFn() },
    )
    try {
      // Only the failed runs, to keep the request light
      const response = await provider.getTaskRuns({
        documentFormat: DocumentFormat.PI_JSON,
        taskRunStatusIds: [TaskStatusId.F, TaskStatusId.I, TaskStatusId.T],
        startDispatchTime: convertTimestampToFewsPiParameter(periodStart()),
      })
      apply(
        filterKnownTaskStatus(response.taskRuns ?? []).map((run) =>
          convertFewsPiTaskRunToTaskRun(run),
        ),
      )
    } catch (error) {
      fail()
      console.warn(error)
    }
  })

  // As in the task overview, only workflows the user can see
  const failedKeys = computed(() => {
    const workflowIds = useAvailableWorkflowsStore().workflowIds
    return failedRuns.value
      .filter((run) => workflowIds.includes(run.workflowId))
      .map((run) => run.taskRunId)
  })

  return {
    failedKeys,
    unavailableSince,
    subscribe: (intervalMs: number) => poller.subscribe(intervalMs),
    /** All task runs of at least the last day, requested by someone else. */
    report(taskRuns: TaskRun[]): void {
      apply(taskRuns)
      poller.postpone()
    },
    reportFailure(): void {
      fail()
      poller.postpone()
    },
    allSeen: (keys: string[]) => seen.allSeen(keys),
    markSeen: (keys: string[]) => seen.markSeen(keys),
  }
})
