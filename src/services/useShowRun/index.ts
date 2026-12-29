import {
  DocumentFormat,
  PiWebserviceProvider,
  TaskStatus as TaskStatusId,
  type TaskRunsFilter,
} from '@deltares/fews-pi-requests'
import { computed, nextTick } from 'vue'
import { useRoute } from 'vue-router'

import { convertTimestampToFewsPiParameter } from '@/lib/date'
import { createTransformRequestFn } from '@/lib/requests/transformRequest'
import {
  convertFewsPiTaskRunToTaskRun,
  filterKnownTaskStatus,
  type TaskRun,
} from '@/lib/taskruns'
import { configManager } from '@/services/application-config'
import { useMapRunsStore } from '@/stores/mapRuns'
import { useTaskRunColorsStore } from '@/stores/taskRunColors'
import { useTaskRunsStore } from '@/stores/taskRuns'

/**
 * What came of it. There is a text for the user, but not for `shown` and
 * `overtaken`.
 */
export type ShowRunAnswer =
  | 'shown'
  | 'current'
  | 'currentBehindPicked'
  | 'noData'
  | 'elsewhere'
  | 'unknown'
  | 'failed'
  /** The user asked for another one meanwhile, so nothing was done */
  | 'overtaken'

type RunToShow = Pick<TaskRun, 'taskRunId'> & {
  dispatchTimestamp?: number | null
}

const MINUTE_MS = 60_000

/** The last press, of all rows and messages: that is the run to show */
let lastRequest = 0

/** Shows the result of a task run on the display that is open. Call in setup. */
export function useShowRun() {
  // Without a router in some places that show parts of the app
  const route = useRoute() as ReturnType<typeof useRoute> | undefined
  const taskRunsStore = useTaskRunsStore()

  const routeName = computed(() => String(route?.name ?? ''))
  // A dashboard can have both, with nodes of their own
  const isDashboard = computed(() => routeName.value === 'TopologyDashboard')
  const hasMap = computed(
    () =>
      isDashboard.value || routeName.value.startsWith('TopologySpatialDisplay'),
  )
  /** Whether the open display shows the runs that are picked */
  const canShowRuns = computed(
    () => hasMap.value || routeName.value === 'TopologyTimeSeries',
  )

  const shownNodeId = computed(() =>
    isDashboard.value ? undefined : [route?.params.nodeId ?? []].flat().at(-1),
  )

  function showRun(run: RunToShow): Promise<ShowRunAnswer> {
    return answerRequest(run, ++lastRequest)
  }

  async function answerRequest(
    run: RunToShow,
    request: number,
  ): Promise<ShowRunAnswer> {
    const nodeId = shownNodeId.value
    let found: TaskRun | undefined
    let isKnown = false
    try {
      found = await findRun(run, nodeId)
      isKnown = !!found || (!!nodeId && !!(await findRun(run)))
    } catch (error) {
      console.error(`Failed to find task run "${run.taskRunId}": ${error}`)
      return request === lastRequest ? 'failed' : 'overtaken'
    }
    if (request !== lastRequest) return 'overtaken'

    // Another node was chosen meanwhile, which can have no data of the run
    if (nodeId !== shownNodeId.value) return answerRequest(run, request)

    if (!found) return isKnown ? 'noData' : 'unknown'
    taskRunsStore.renewTaskRuns([found])
    if (found.isCurrent) {
      // A map that shows a picked run does not show this one
      const { shownIds } = useMapRunsStore()
      const isBehind = taskRunsStore.selectedTaskRunIds.some(
        (id) => id !== found.taskRunId && shownIds.has(id),
      )
      return isBehind ? 'currentBehindPicked' : 'current'
    }
    await pick(found)
    return canShowRuns.value ? 'shown' : 'elsewhere'
  }

  /** Like a tick in the panel with the non-current data */
  async function pick(run: TaskRun): Promise<void> {
    // Not before it is needed: it asks FEWS for the colours
    const colorsStore = useTaskRunColorsStore()
    if (!colorsStore.getColor(run.taskRunId)) {
      colorsStore.assignColor(run.taskRunId)
    }
    const picked = [...taskRunsStore.selectedTaskRuns]
    if (!hasMap.value || picked.length === 0) {
      if (!taskRunsStore.taskRunIsSelected(run))
        taskRunsStore.toggleTaskRun(run)
      return
    }
    // Charts show all picked runs, but a map one of them: the first one that is
    // picked while there is none, see useTaskRunSelection
    const mapIds = new Set(taskRunsStore.mapTaskRunIds)
    taskRunsStore.clearSelectedTaskRuns()
    await nextTick()
    taskRunsStore.toggleTaskRun(run)
    await nextTick()
    for (const other of picked) {
      if (!taskRunsStore.taskRunIsSelected(other)) {
        const leaveMaps = !mapIds.has(other.taskRunId)
        taskRunsStore.toggleTaskRun(other, { leaveMaps })
      }
    }
  }

  /** Another one when another display or node is opened */
  const displayKey = computed(() => `${routeName.value}|${shownNodeId.value}`)

  return { canShowRuns, displayKey, showRun }
}

/** The task run as it is now, if it has data for the node */
async function findRun(
  { taskRunId, dispatchTimestamp }: RunToShow,
  topologyNodeId?: string,
): Promise<TaskRun | undefined> {
  const provider = new PiWebserviceProvider(
    configManager.get('VITE_FEWS_WEBSERVICES_URL'),
    { transformRequestFn: createTransformRequestFn() },
  )
  // For a node the same request as the panel with the non-current data
  const filter: TaskRunsFilter = topologyNodeId
    ? {
        topologyNodeId,
        forecastCount: 99999,
        startForecastTime: '1900-01-01T00:00:00Z',
        endForecastTime: '3000-12-31T23:59:59Z',
        startDispatchTime: dispatchTimestamp
          ? convertTimestampToFewsPiParameter(dispatchTimestamp - MINUTE_MS)
          : undefined,
        taskRunStatusIds: [
          TaskStatusId.A,
          TaskStatusId.B,
          TaskStatusId.C,
          TaskStatusId.D,
        ],
      }
    : { taskRunIds: [taskRunId] }
  const response = await provider.getTaskRuns({
    ...filter,
    documentFormat: DocumentFormat.PI_JSON,
  })
  const taskRun = filterKnownTaskStatus(response.taskRuns ?? []).find(
    ({ id }) => id === taskRunId,
  )
  return taskRun && convertFewsPiTaskRunToTaskRun(taskRun)
}
