import {
  DocumentFormat,
  PiWebserviceProvider,
  type TaskRunsFilter,
} from '@deltares/fews-pi-requests'
import { convertTimestampToFewsPiParameter } from '@/lib/date'
import { createTransformRequestFn } from '@/lib/requests/transformRequest'
import { findPreviousRun, type ModelRun } from '@/lib/runs/previousRun'
import { convertFewsPiTaskRunToTaskRun, type TaskRun } from '@/lib/taskruns'
import { fetchWhatIfScenarioForTaskRun } from '@/services/useTasksRuns'

/** Why there is no run to pick */
export type NotFound =
  /** FEWS does not know the run of the series any more */
  | 'unknownRun'
  /** The model has no earlier run with the same settings */
  | 'none'

const DAY = 86_400_000
/** How far to look back for a run; most models run each day or more often */
const SEARCH_DAYS = [7, 90]
const FIRST_TIME = Date.UTC(1900, 0, 1)

/**
 * Finds the run before a task run, as a pick. FEWS has no request for "the run
 * before this one", so it comes from the runs of the workflow.
 */
export async function findPreviousTaskRun(
  baseUrl: string,
  taskRunId: string,
  controller: AbortController,
): Promise<TaskRun | NotFound> {
  const provider = new PiWebserviceProvider(baseUrl, {
    transformRequestFn: createTransformRequestFn({ controller }),
  })
  async function fetchRuns(filter: TaskRunsFilter): Promise<ModelRun[]> {
    const { taskRuns } = await provider.getTaskRuns({
      ...filter,
      documentFormat: DocumentFormat.PI_JSON,
    })
    return taskRuns ?? []
  }

  const runs = await fetchRuns({ taskRunIds: taskRunId })
  const run = runs.find(({ id }) => id === taskRunId)
  const t0 = Date.parse(run?.time0 ?? '')
  if (!run || Number.isNaN(t0)) return 'unknownRun'
  for (const start of [
    ...SEARCH_DAYS.map((days) => t0 - days * DAY),
    FIRST_TIME,
  ]) {
    const previous = findPreviousRun(
      run,
      await fetchRuns({
        workflowId: run.workflowId,
        startForecastTime: convertTimestampToFewsPiParameter(start),
        endForecastTime: convertTimestampToFewsPiParameter(t0),
      }),
    )
    if (previous) {
      // As in the panel, which shows the scenario of a what-if run
      const scenario = await fetchWhatIfScenarioForTaskRun(provider, previous)
      return convertFewsPiTaskRunToTaskRun(previous, scenario)
    }
  }
  return 'none'
}
