import type { DisplayConfig } from '@/lib/display/DisplayConfig'
import type { TaskRun } from '@/lib/taskruns'

/** A picked run that a display has nothing of */
export interface MissingPick {
  taskRunId: string
  reason: 'gone' | 'failed' | 'noData'
  /** Undefined when only the id is known */
  run?: TaskRun
}

/** What the picks say of themselves, see the store of the task runs */
interface Picks {
  known: readonly TaskRun[]
  unknown: readonly {
    taskRunId: string
    state: 'loading' | 'failed' | 'retrying' | 'gone'
  }[]
}

/**
 * The picks that a display shows nothing of, and why. That it has no data of a
 * run is only said of a run that it was asked with, and when FEWS says for its
 * series of which run they are.
 */
export function getMissingPicks(
  config: Pick<DisplayConfig, 'pickedTaskRunIds' | 'subplots'> | undefined,
  { known, unknown }: Picks,
): MissingPick[] {
  const missing = unknown.flatMap<MissingPick>(({ taskRunId, state }) => {
    if (state === 'loading') return []
    return [{ taskRunId, reason: state === 'gone' ? 'gone' : 'failed' }]
  })
  const shown = new Set(
    config?.subplots.flatMap(({ series }) =>
      series.flatMap(({ taskRunId }) => taskRunId ?? []),
    ),
  )
  if (shown.size === 0) return missing
  const asked = new Set(config?.pickedTaskRunIds)
  const withoutData = known.filter(
    ({ taskRunId }) => asked.has(taskRunId) && !shown.has(taskRunId),
  )
  return [
    ...missing,
    ...withoutData.map((run) => ({
      taskRunId: run.taskRunId,
      reason: 'noData' as const,
      run,
    })),
  ]
}
