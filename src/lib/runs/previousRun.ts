import type { TaskRun as FewsPiTaskRun } from '@deltares/fews-pi-requests'
import { TaskStatus } from '@/lib/taskruns/types'
import { getWhatIfScenarioId } from '@/lib/taskruns/whatIf'

/** A task run with its what-if settings, which the types do not have yet */
export type ModelRun = FewsPiTaskRun & {
  whatIfTemplateId?: string
  whatIfScenarioId?: string
  whatIfId?: string
}

const FINISHED = new Set<string>([
  TaskStatus.Approved,
  TaskStatus.ApprovedPartlySuccessful,
  TaskStatus.CompletedFullySuccessful,
  TaskStatus.CompletePartlySuccessful,
])

const getSettings = (run: ModelRun) =>
  JSON.stringify([
    run.workflowId,
    // A forecast and e.g. an update of states are not runs of one kind
    run.forecast,
    run.whatIfTemplateId || null,
    getWhatIfScenarioId(run) ?? null,
  ])

/**
 * The last finished run of the same workflow and what-if settings with an
 * earlier T0. Of several with that T0 it is the one that was started last.
 */
export function findPreviousRun(
  run: ModelRun,
  candidates: readonly ModelRun[],
): ModelRun | undefined {
  const t0 = Date.parse(run.time0)
  const settings = getSettings(run)
  return candidates
    .filter(
      (other) =>
        FINISHED.has(other.status) &&
        Date.parse(other.time0) < t0 &&
        getSettings(other) === settings,
    )
    .toSorted(
      (a, b) =>
        Date.parse(b.time0) - Date.parse(a.time0) ||
        (Date.parse(b.dispatchTime) || 0) - (Date.parse(a.dispatchTime) || 0),
    )[0]
}

/** "Discharge [2]" and "Discharge [3]" are the same series of another run */
export function getNameWithoutIndex(name: string): string {
  return name
    .replaceAll(/\[\d+\]/g, ' ')
    .replaceAll(/\s+/g, ' ')
    .trim()
}

/**
 * The previous run of each current run, as far as a list of all runs that were
 * dispatched since a time tells. A run that started before that time can have
 * a later one that is not in the list, so it is not named.
 */
export function findPreviousOfCurrent(
  runs: readonly ModelRun[],
  since: number,
): [taskRunId: string, previousTaskRunId: string][] {
  return runs.flatMap((run) => {
    const previous = run.current ? findPreviousRun(run, runs) : undefined
    return previous && Date.parse(previous.time0) >= since
      ? [[run.id, previous.id]]
      : []
  })
}
