import {
  DocumentFormat,
  PiWebserviceProvider,
} from '@deltares/fews-pi-requests'
import { usePiTaskRuns } from '@deltares/fews-web-oc-composables'
import { defineStore } from 'pinia'
import {
  computed,
  onScopeDispose,
  ref,
  shallowRef,
  toValue,
  watch,
  type MaybeRefOrGetter,
} from 'vue'
import { useI18n } from 'vue-i18n'

import { toHumanReadableDateTime } from '@/lib/date'
import { createTransformRequestFn } from '@/lib/requests/transformRequest'
import {
  convertFewsPiTaskRunToTaskRun,
  filterKnownTaskStatus,
  getTaskStatusCategory,
  getTaskStatusForCode,
  isEndStatus,
  type TaskRun,
  TaskStatus,
  TaskStatusCategory,
} from '@/lib/taskruns'

import { configManager } from '@/services/application-config'
import { systemTimeAuthority } from '@/services/system-time'
import { useKeptForSession } from '@/services/useKeptForSession'

import { type AlertType, useAlertsStore } from './alerts'
import { useAvailableWorkflowsStore } from './availableWorkflows'

const POLL_INTERVAL_SECONDS = 10
/**
 * How long to wait before each question for the task run of a task. The last
 * one is repeated: a run can wait for hours when all servers are busy.
 */
const LOOKUP_DELAYS_SECONDS = [1, 2, 4, 8, 15, 30, 60]
/** A task or run that was just made can be missing from an answer */
const MISSING_ANSWERS_UNTIL_UNKNOWN = 3
/** A busy server can take a while; just under a minute, for the timers */
const MISSING_MS_UNTIL_UNKNOWN = 55_000

/** Answers in a row without the task or run that was asked for */
interface Missing {
  since: number
  count: number
}

function countMissingAnswer(previous: Missing | undefined): Missing {
  return {
    since: previous?.since ?? performance.now(),
    count: (previous?.count ?? 0) + 1,
  }
}

function isGone({ since, count }: Missing): boolean {
  return (
    count >= MISSING_ANSWERS_UNTIL_UNKNOWN &&
    performance.now() - since >= MISSING_MS_UNTIL_UNKNOWN
  )
}

/** The name and T0 of a scenario, for the message at the end of its run */
export interface TaskLabel {
  name: string
  timeZeroTimestamp: number
}

interface FollowedTask {
  taskId: string
  label?: TaskLabel
}

interface Followed {
  /** Tasks of which the task run is not known yet */
  tasks: FollowedTask[]
  /** Task runs that give a message when they end */
  taskRunIds: string[]
  /** By task run id */
  labels: Record<string, TaskLabel>
}

/** What is known of a task that was followed by its task id */
export interface TaskLookup {
  taskRunId?: string
  /** Of a task that ended without a task run */
  endStatus?: TaskStatus
  /** The server does not know the task */
  isUnknown?: boolean
  /** Since when the server gives no answer */
  failingSince?: number
}

type EndStatus = TaskStatus | 'unknown'

function readFollowed(stored: unknown): Followed {
  const { tasks, taskRunIds, labels } = (stored ?? {}) as Partial<Followed>
  return {
    tasks: Array.isArray(tasks) ? tasks : [],
    taskRunIds: Array.isArray(taskRunIds) ? taskRunIds : [],
    labels: labels ?? {},
  }
}

function isNotFound(error: unknown): boolean {
  // The request library passes the response as the cause
  const cause = error instanceof Error ? error.cause : undefined
  return cause instanceof Response && cause.status === 404
}

export const useTaskRunMonitorStore = defineStore('taskRunMonitor', () => {
  const { t } = useI18n()

  const alertsStore = useAlertsStore()
  const availableWorkflowsStore = useAvailableWorkflowsStore()

  const baseUrl = configManager.get('VITE_FEWS_WEBSERVICES_URL')
  const provider = new PiWebserviceProvider(baseUrl, {
    transformRequestFn: createTransformRequestFn(),
  })

  const { value: followed, isReady } = useKeptForSession(
    'task-run-monitor',
    readFollowed,
  )
  const lookups = ref<Record<string, TaskLookup>>({})

  // Task runs that someone wants to know the status of, without a message
  const watchers = shallowRef<MaybeRefOrGetter<string[]>[]>([])
  const requestedTaskRunIds = computed<string[]>(() =>
    isReady.value
      ? [
          ...new Set([
            ...followed.value.taskRunIds,
            ...watchers.value.flatMap((ids) => toValue(ids)),
          ]),
        ]
      : [],
  )

  // We use the "taskruns" endpoint rather than the seemingly more obvious
  // "taskrunstatus" endpoint, as the former
  //    1. Allows us to specify multiple taskRunIds for a single request.
  //    2. Uses taskRunIds instead of taskIds, which are easier to work with
  //       in the existing code base.
  const {
    taskRuns: rawTaskRuns,
    hasLoaded,
    error: requestError,
  } = usePiTaskRuns({
    filter: () =>
      requestedTaskRunIds.value.length > 0
        ? { taskRunIds: requestedTaskRunIds.value }
        : undefined,
    refresh: {
      intervalMs: POLL_INTERVAL_SECONDS * 1000,
    },
  })

  /** The last answer about the requested task runs */
  const taskRuns = shallowRef<TaskRun[]>([])
  const unknownTaskRunIds = ref<string[]>([])
  /** Since when asking for the task runs fails */
  const failingSince = ref<number>()
  const missingAnswers = new Map<string, Missing>()

  watch(requestError, (error) => {
    if (error) failingSince.value ??= systemTimeAuthority.now().getTime()
  })

  watch([rawTaskRuns, hasLoaded], () => {
    // Emptied for other task runs, which is not an answer
    if (!hasLoaded.value) return
    failingSince.value = undefined
    countMissing(new Set(rawTaskRuns.value.map((taskRun) => taskRun.id)))
    taskRuns.value = filterKnownTaskStatus(rawTaskRuns.value).map((taskRun) =>
      convertFewsPiTaskRunToTaskRun(taskRun),
    )
  })

  function countMissing(answeredIds: Set<string>): void {
    for (const id of requestedTaskRunIds.value) {
      if (answeredIds.has(id)) {
        forgetMissing(id)
        continue
      }
      const missing = countMissingAnswer(missingAnswers.get(id))
      missingAnswers.set(id, missing)
      if (isGone(missing) && !unknownTaskRunIds.value.includes(id)) {
        unknownTaskRunIds.value = [...unknownTaskRunIds.value, id]
      }
    }
  }

  /** It turned up again, or someone wants to follow it again */
  function forgetMissing(taskRunId: string): void {
    missingAnswers.delete(taskRunId)
    if (!unknownTaskRunIds.value.includes(taskRunId)) return
    unknownTaskRunIds.value = unknownTaskRunIds.value.filter(
      (id) => id !== taskRunId,
    )
  }

  availableWorkflowsStore
    .waitForFetch()
    .then(() => {
      // We use the available workflows to obtain the name of the workflow to
      // show in the alert, these available workflows are fetched upon opening
      // the WebOC. This task run monitor is also started immediately, and we
      // may immediately fetch task run status updates for monitored
      // taskRunIds persisted in session storage. This status update may (and
      // often will) finish quicker than fetching the available workflows, in
      // which case we cannot generate a valid name in the notification.
      // Hence, we only setup the watcher for fetched task runs after the
      // available workflows have been fetched.
      // Note: this watcher cannot be cleaned up automatically, but we'll
      //       never need to clean it up as this store lives as long as the app.
      watch(
        [taskRuns, unknownTaskRunIds],
        () => {
          taskRuns.value.forEach(handleTaskRun)
          unknownTaskRunIds.value.forEach(handleUnknownTaskRun)
        },
        // Run immediately such that we can check task runs for taskRunIds
        // persisted in session storage.
        { immediate: true },
      )
    })
    .catch((error) =>
      console.error(`Failed to initialise task run monitor: ${error}`),
    )

  function handleTaskRun(taskRun: TaskRun): void {
    const { taskRunId, status } = taskRun
    // Keep monitoring tasks that can still change.
    if (!isFollowed(taskRunId) || !isEndStatus(status)) return

    // Add alert to show a notification to the user, then unfollow this task
    // run, as it will no longer change status.
    const label = followed.value.labels[taskRunId]
    if (label) {
      addScenarioAlert(label, status, taskRun)
    } else {
      const workflow = availableWorkflowsStore.byId(taskRun.workflowId)
      const message = t('workflow.taskRunFinishedMessage', {
        name: workflow?.name ?? t('workflow.unknownWorkflow'),
        datetime: toHumanReadableDateTime(taskRun.dispatchTimestamp),
        statusVerb: t(`workflow.endedAs.${getEndKey(status)}`),
      })
      alertsStore.addAlert({ type: getAlertType(status), message })
    }
    unfollow(taskRunId)
  }

  function handleUnknownTaskRun(taskRunId: string): void {
    if (!isFollowed(taskRunId)) return
    addUnknownAlert(followed.value.labels[taskRunId])
    unfollow(taskRunId)
  }

  function addUnknownAlert(label: TaskLabel | undefined): void {
    if (label) {
      addScenarioAlert(label, 'unknown')
    } else {
      const message = t('workflow.taskRunUnknownMessage')
      alertsStore.addAlert({ type: 'warning', message })
    }
  }

  function addScenarioAlert(
    { name, timeZeroTimestamp }: TaskLabel,
    status: EndStatus,
    taskRun?: TaskRun,
  ): void {
    const hasResult =
      status !== 'unknown' &&
      getTaskStatusCategory(status) !== TaskStatusCategory.Failed
    alertsStore.addAlert({
      type: getAlertType(status),
      message: t(`whatIfRuns.ended.${getEndKey(status)}`, {
        name,
        timeZero: toHumanReadableDateTime(timeZeroTimestamp),
      }),
      result: hasResult && taskRun ? { name, taskRun } : undefined,
    })
  }

  /**
   * Follows a task that was just started, until its run ends. A task run is
   * only created when a task is assigned to a machine that will run it, so the
   * server is asked for it until there is one.
   */
  function followByTaskId(taskId: string, label?: TaskLabel): void {
    if (followed.value.tasks.some((task) => task.taskId === taskId)) return
    const task: FollowedTask = { taskId, label }
    followed.value.tasks = [...followed.value.tasks, task]
    void findTaskRun(task)
  }

  // Another one after each sign-out, which ends the questions of before it
  let session = 0
  const timers = new Set<ReturnType<typeof setTimeout>>()

  function wait(seconds: number): Promise<void> {
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        timers.delete(timer)
        resolve()
      }, seconds * 1000)
      timers.add(timer)
    })
  }

  function endSession(): void {
    session++
    timers.forEach((timer) => clearTimeout(timer))
    timers.clear()
    lookups.value = {}
    unknownTaskRunIds.value = []
    taskRuns.value = []
    failingSince.value = undefined
    missingAnswers.clear()
  }
  onScopeDispose(endSession)

  watch(
    isReady,
    (ready) => {
      if (ready) followed.value.tasks.forEach((task) => void findTaskRun(task))
      else endSession()
    },
    { immediate: true, flush: 'sync' },
  )

  async function findTaskRun(task: FollowedTask): Promise<void> {
    // We get a taskId, which is (obviously) different from a taskRunId. For
    // scheduled tasks, multiple taskRunIds can be created from a single
    // taskId. However, single-shot tasks (such as the what-if scenario runs
    // we are expecting here) will always have a unique taskId, which has a
    // unique associated taskRunId.
    const ownSession = session
    let lookup: TaskLookup = {}
    let missing: Missing | undefined
    let attempt = 0
    while (!isDecided(lookup)) {
      await wait(
        LOOKUP_DELAYS_SECONDS[
          Math.min(attempt, LOOKUP_DELAYS_SECONDS.length - 1)
        ],
      )
      attempt++
      try {
        const answer = await askForTaskRun(task.taskId)
        missing = answer ? undefined : countMissingAnswer(missing)
        lookup = answer ?? {}
      } catch (error) {
        missing = isNotFound(error) ? countMissingAnswer(missing) : undefined
        lookup = {
          failingSince:
            lookup.failingSince ?? systemTimeAuthority.now().getTime(),
        }
      }
      if (missing && isGone(missing)) lookup = { isUnknown: true }
      if (ownSession !== session) return
      lookups.value[task.taskId] = lookup
    }
    endLookup(task, lookup)
  }

  function isDecided(lookup: TaskLookup): boolean {
    return !!(lookup.taskRunId || lookup.endStatus || lookup.isUnknown)
  }

  /** Nothing when FEWS does not know the task, or not yet */
  async function askForTaskRun(
    taskId: string,
  ): Promise<TaskLookup | undefined> {
    const { taskRunId, code } = await provider.getTaskRunStatus({
      documentFormat: DocumentFormat.PI_JSON,
      taskId,
    })
    if (taskRunId) return { taskRunId }
    // Cancelled while it waited, or a server that does not give the id
    const status = getTaskStatusForCode(code)
    // Also the code for a task that is not there
    if (status === TaskStatus.Invalid) return undefined
    return status && isEndStatus(status) ? { endStatus: status } : {}
  }

  function endLookup({ taskId, label }: FollowedTask, lookup: TaskLookup) {
    followed.value.tasks = followed.value.tasks.filter(
      (task) => task.taskId !== taskId,
    )
    if (lookup.taskRunId) {
      if (label) followed.value.labels[lookup.taskRunId] = label
      follow(lookup.taskRunId)
    } else if (lookup.isUnknown) {
      addUnknownAlert(label)
    } else if (lookup.endStatus && label) {
      addScenarioAlert(label, lookup.endStatus)
    }
  }

  function follow(taskRunId: string): void {
    if (isFollowed(taskRunId)) return
    forgetMissing(taskRunId)
    followed.value.taskRunIds = [...followed.value.taskRunIds, taskRunId]
  }

  function unfollow(taskRunId: string): void {
    followed.value.taskRunIds = followed.value.taskRunIds.filter(
      (id) => id !== taskRunId,
    )
  }

  function isFollowed(taskRunId: string): boolean {
    return followed.value.taskRunIds.includes(taskRunId)
  }

  /** Includes these in the requests for task runs, without a message. */
  function watchTaskRuns(taskRunIds: MaybeRefOrGetter<string[]>): void {
    watchers.value = [...watchers.value, taskRunIds]
  }

  return {
    lookups,
    taskRuns,
    unknownTaskRunIds,
    failingSince,
    followByTaskId,
    follow,
    unfollow,
    isFollowed,
    watchTaskRuns,
  }
})

/** The key of the texts for this end */
function getEndKey(status: EndStatus): string {
  if (status === 'unknown') return 'unknown'
  if (status === TaskStatus.Terminated) return 'terminated'
  switch (getTaskStatusCategory(status)) {
    case TaskStatusCategory.Failed:
      return 'failed'
    case TaskStatusCategory.PartlyCompleted:
      return 'partlyCompleted'
    default:
      return 'completed'
  }
}

function getAlertType(status: EndStatus): AlertType {
  if (status === 'unknown') return 'warning'
  switch (getTaskStatusCategory(status)) {
    case TaskStatusCategory.Failed:
      return 'error'
    case TaskStatusCategory.PartlyCompleted:
      return 'warning'
    default:
      return 'success'
  }
}
