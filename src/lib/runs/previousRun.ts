import type { TaskRun as FewsPiTaskRun } from '@deltares/fews-pi-requests'
import type { DisplayConfig } from '@/lib/display/DisplayConfig'
import type { ChartSeries } from '@/lib/charts/types/ChartSeries'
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
 * The series of a run in the display that was asked for that run, the ones
 * with the name of the given one first. Only their headers can tell which of
 * them it is.
 */
export function getSeriesOfRun(
  displays: readonly DisplayConfig[],
  display: Pick<DisplayConfig, 'plotId' | 'title' | 'index'>,
  item: Pick<ChartSeries, 'name' | 'locationId'>,
  taskRunId: string,
): { sameName: string[]; others: string[] } {
  // The id of a plot that FEWS gives none is another one in each answer
  const found =
    displays.find(({ plotId }) => plotId === display.plotId) ??
    displays.find(
      ({ title, index }) => title === display.title && index === display.index,
    )
  const name = getNameWithoutIndex(item.name)
  const keys = { sameName: new Set<string>(), others: new Set<string>() }
  for (const other of found?.subplots.flatMap(({ series }) => series) ?? []) {
    if (other.taskRunId !== taskRunId) continue
    if (other.locationId !== item.locationId) continue
    const isSameName = getNameWithoutIndex(other.name) === name
    for (const key of other.dataResources) {
      keys[isSameName ? 'sameName' : 'others'].add(key)
    }
  }
  const getRequests = (selected: Set<string>) =>
    (found?.requests ?? []).flatMap(({ key, request }) =>
      key !== undefined && selected.has(key) ? [request] : [],
    )
  return {
    sameName: getRequests(keys.sameName),
    others: getRequests(keys.others),
  }
}
