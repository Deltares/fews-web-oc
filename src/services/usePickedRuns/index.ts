import {
  DocumentFormat,
  PiWebserviceProvider,
} from '@deltares/fews-pi-requests'
import { computed, toValue, type MaybeRefOrGetter } from 'vue'
import { createTransformRequestFn } from '@/lib/requests/transformRequest'
import {
  convertFewsPiTaskRunToTaskRun,
  filterKnownTaskStatus,
  isWhatIfRun,
} from '@/lib/taskruns'
import { configManager } from '@/services/application-config'
import { fetchWhatIfScenarioForTaskRun } from '@/services/useTasksRuns'
import { useTaskRunsStore } from '@/stores/taskRuns'

/** The charts and maps wait for the answer, so not for ever */
const TIMEOUT_MS = 15_000

/** Asked for already, by the page as a whole */
const underWay = new Set<string>()

/**
 * Asks FEWS which runs the picks are of which only the id is known, in one
 * request for all.
 */
export async function loadUnknownPicks(): Promise<void> {
  const store = useTaskRunsStore()
  const ids = store.unknownPicks
    .filter(({ state, taskRunId }) => {
      return state === 'loading' && !underWay.has(taskRunId)
    })
    .map(({ taskRunId }) => taskRunId)
  if (ids.length === 0) return

  ids.forEach((id) => underWay.add(id))
  const controller = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  // Also when the request does not get as far as FEWS
  const isLate = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort()
      reject(new Error('No answer in time'))
    }, TIMEOUT_MS)
  })
  const provider = new PiWebserviceProvider(
    configManager.get('VITE_FEWS_WEBSERVICES_URL'),
    { transformRequestFn: createTransformRequestFn({ controller }) },
  )
  try {
    const request = provider.getTaskRuns({
      taskRunIds: ids,
      documentFormat: DocumentFormat.PI_JSON,
    })
    const { taskRuns } = await Promise.race([request, isLate])
    const answer = (taskRuns ?? []).filter(({ id }) => ids.includes(id))
    store.renewTaskRuns(
      filterKnownTaskStatus(answer).map((run) =>
        convertFewsPiTaskRunToTaskRun(run),
      ),
    )
    // FEWS has it, but with a status that is not known here: not gone
    const present = new Set(answer.map(({ id }) => id))
    store.setPickState([...present], 'failed')
    store.setPickState(
      ids.filter((id) => !present.has(id)),
      'gone',
    )
    // The panel shows the scenario of a what-if run; nothing waits for it
    for (const run of filterKnownTaskStatus(answer).filter(isWhatIfRun)) {
      void fetchWhatIfScenarioForTaskRun(provider, run).then((scenario) =>
        store.renewTaskRuns([convertFewsPiTaskRunToTaskRun(run, scenario)]),
      )
    }
  } catch (error) {
    console.error('The picked runs could not be loaded', error)
    store.setPickState(ids, 'failed')
  } finally {
    clearTimeout(timer)
    ids.forEach((id) => underWay.delete(id))
  }
}

/** Asks once more for the picks of which the request failed */
export function retryUnknownPicks(): Promise<void> {
  const store = useTaskRunsStore()
  const failed = store.unknownPicks.filter(({ state }) => state === 'failed')
  store.setPickState(
    failed.map(({ taskRunId }) => taskRunId),
    'loading',
  )
  return loadUnknownPicks()
}

/**
 * The filter of a display that shows the picked runs, once these are known:
 * the display is asked for one time, and not for a run that is gone.
 */
export function useFilterAfterPicks<T>(
  filter: MaybeRefOrGetter<T | undefined>,
) {
  const store = useTaskRunsStore()
  return computed(() => (store.isLoadingPicks ? undefined : toValue(filter)))
}
