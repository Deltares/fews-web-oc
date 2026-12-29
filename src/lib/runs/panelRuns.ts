import { sortTasks, type TaskRun } from '@/lib/taskruns'

/** The runs as the panel with the picked runs and the map list show them */
export interface PanelRuns {
  /** Current runs that are always shown, so not picked */
  current: TaskRun[]
  /** All picked runs, also a current one and those the list does not hold */
  picked: TaskRun[]
  /** The rest of the list */
  older: TaskRun[]
}

export function getPanelRuns(
  listed: readonly TaskRun[],
  picked: readonly TaskRun[],
): PanelRuns {
  const pickedIds = new Set(picked.map((run) => run.taskRunId))
  const rest = listed
    .filter((run) => !pickedIds.has(run.taskRunId))
    .toSorted(sortTasks)
  return {
    current: rest.filter((run) => run.isCurrent),
    picked: picked.toSorted(sortTasks),
    older: rest.filter((run) => !run.isCurrent),
  }
}

/** From this many runs on the older ones can be searched */
export const SEARCH_FROM = 11

/** The runs of which the texts have every word of the query, in any order */
export function searchRuns<T>(
  runs: readonly T[],
  query: string,
  getTexts: (run: T) => (string | null | undefined)[],
): T[] {
  const words = query.toLocaleLowerCase().split(/\s+/).filter(Boolean)
  if (words.length === 0) return [...runs]
  return runs.filter((run) => {
    const text = getTexts(run).filter(Boolean).join(' ').toLocaleLowerCase()
    return words.every((word) => text.includes(word))
  })
}
