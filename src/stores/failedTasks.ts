import {
  DocumentFormat,
  PiWebserviceProvider,
  TaskStatus as TaskStatusId,
} from '@deltares/fews-pi-requests'
import { defineStore } from 'pinia'
import { computed, shallowRef } from 'vue'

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
import {
  nextFailure,
  REFUSED_RETRY_MS,
  type RequestFailure,
} from '@/services/useSharedPolling/requestFailure'
import { useAvailableWorkflowsStore } from './availableWorkflows'

/** The period of the task overview when it opens. */
export const FAILED_TASKS_PERIOD_HOURS = 24

function periodStart(): number {
  return (
    systemTimeAuthority.now().getTime() -
    FAILED_TASKS_PERIOD_HOURS * 60 * 60 * 1000
  )
}

/** Remembers the dispatch time, to know when to forget the run */
function seenKey(run: TaskRun): string {
  return `${run.dispatchTimestamp ?? 'none'}|${run.taskRunId}`
}

/** The tasks of the last day that failed. */
export const useFailedTasksStore = defineStore('failedTasks', () => {
  const runs = shallowRef<TaskRun[]>([])
  const requestFailure = shallowRef<RequestFailure>()
  let retryAt = 0
  let succeeded = false
  let reloading: Promise<void> | undefined
  const seen = useSeenFailures('tasks')

  function apply(taskRuns: TaskRun[]): void {
    const start = periodStart()
    runs.value = taskRuns.filter(
      (run) =>
        getTaskStatusCategory(run.status) === TaskStatusCategory.Failed &&
        (run.dispatchTimestamp ?? start) >= start,
    )
    succeed()
    // A run that is missing from a response can come back, so only forget it
    // when it is older than the period
    seen.forget((key) => Number(key.split('|')[0]) < start)
  }

  function succeed(): void {
    succeeded = true
    requestFailure.value = undefined
    retryAt = 0
  }

  function fail(error: unknown): void {
    // The last list stays
    requestFailure.value = nextFailure(requestFailure.value, error, succeeded)
    if (requestFailure.value.refused) retryAt = Date.now() + REFUSED_RETRY_MS
  }

  /** Without the workflows nothing can be counted or shown. */
  function reloadWorkflows(evenIfRefused = false): Promise<void> | undefined {
    const workflows = useAvailableWorkflowsStore()
    const { failure } = workflows
    if (!failure || (failure.refused && !evenIfRefused)) return reloading
    reloading ??= workflows
      .fetch()
      .catch(console.warn)
      .finally(() => (reloading = undefined))
    return reloading
  }

  const poller = createSharedPoller(async () => {
    await reloadWorkflows()
    if (Date.now() < retryAt) return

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
      fail(error)
      console.warn(error)
    }
  })

  // As in the task overview, only workflows the user can see
  const failedRuns = computed(() => {
    const workflowIds = useAvailableWorkflowsStore().workflowIds
    return runs.value.filter((run) => workflowIds.includes(run.workflowId))
  })

  return {
    failedRuns,
    /** Set while the runs, or the workflows to count them by, fail to load */
    failure: computed(
      () => requestFailure.value ?? useAvailableWorkflowsStore().failure,
    ),
    subscribe: (intervalMs: number) => poller.subscribe(intervalMs),
    /**
     * The task overview opens: it is about to request what `report` needs, and
     * what was refused is worth another try.
     */
    open(covers: boolean): void {
      retryAt = 0
      void reloadWorkflows(true)
      if (covers) poller.postpone()
    },
    /** All task runs of at least the last day, requested by someone else. */
    report(taskRuns: TaskRun[]): void {
      apply(taskRuns)
      // The background poll waits, so retry the workflows from here
      void reloadWorkflows()
      poller.postpone()
    },
    /** A request of someone else succeeded, but does not cover the period. */
    reportSuccess(): void {
      succeed()
      void reloadWorkflows()
    },
    reportFailure: fail,
    allSeen: () => seen.allSeen(failedRuns.value.map(seenKey)),
    markSeen: (taskRuns: TaskRun[]) => seen.markSeen(taskRuns.map(seenKey)),
  }
})
