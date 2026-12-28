import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'

import {
  getTaskStatusCategory,
  isEndStatus,
  TaskStatus,
  TaskStatusCategory,
} from '@/lib/taskruns'
import { useKeptForSession } from '@/services/useKeptForSession'
import { type TaskLookup, useTaskRunMonitorStore } from './taskRunMonitor'

const MAX_ROWS = 3

/** A what-if scenario that was sent in this session. */
export interface WhatIfRun {
  taskId: string
  name: string
  workflowId: string
  timeZeroTimestamp: number
  /** Not in the list, such as one of the analysis display */
  isHidden?: boolean
  taskRunId?: string
  /** Without a status it waits for a server */
  status?: TaskStatus | 'unknown'
  dispatchTimestamp?: number | null
  completionTimestamp?: number | null
}

function readRuns(stored: unknown): WhatIfRun[] {
  if (!Array.isArray(stored)) return []
  return stored.filter((run) => typeof run?.taskId === 'string')
}

/** Whether nothing about the run changes any more */
export function hasEnded(run: WhatIfRun): boolean {
  if (!run.status) return false
  return run.status === 'unknown' || isEndStatus(run.status)
}

/** Whether it ended without a result, so sending it again makes sense */
export function hasNoResult(run: WhatIfRun): boolean {
  if (!run.status) return false
  return (
    run.status === 'unknown' ||
    getTaskStatusCategory(run.status) === TaskStatusCategory.Failed
  )
}

/**
 * The what-if scenarios that the user sent in this session, newest first, with
 * what the task run monitor finds out about them.
 */
export const useWhatIfRunsStore = defineStore('whatIfRuns', () => {
  const monitor = useTaskRunMonitorStore()
  const { value: runs, isReady } = useKeptForSession('what-if-runs', readRuns)

  /** What the form sent last, so the same is not computed twice by accident */
  const lastSent = ref<{ values: string; taskId: string }>()

  // Runs that had ended before a reload are asked for once: FEWS can have
  // removed them
  const uncheckedTaskRunIds = ref<string[]>([])
  watch(
    isReady,
    () => {
      uncheckedTaskRunIds.value = runs.value.flatMap(({ taskRunId, status }) =>
        taskRunId && status !== 'unknown' ? [taskRunId] : [],
      )
      if (!isReady.value) lastSent.value = undefined
    },
    { immediate: true, flush: 'sync' },
  )

  monitor.watchTaskRuns(() =>
    runs.value.flatMap((run) =>
      run.taskRunId &&
      (!hasEnded(run) || uncheckedTaskRunIds.value.includes(run.taskRunId))
        ? [run.taskRunId]
        : [],
    ),
  )

  function update(run: WhatIfRun, changes: Partial<WhatIfRun>): void {
    Object.assign(run, changes)
    if (hasNoResult(run) && lastSent.value?.taskId === run.taskId) {
      lastSent.value = undefined
    }
  }

  watch(
    () => monitor.lookups,
    (lookups) => {
      for (const run of runs.value) {
        const lookup = lookups[run.taskId]
        if (lookup && !run.taskRunId) applyLookup(run, lookup)
      }
    },
    { deep: true },
  )

  function applyLookup(run: WhatIfRun, lookup: TaskLookup): void {
    if (lookup.taskRunId) update(run, { taskRunId: lookup.taskRunId })
    else if (lookup.isUnknown) update(run, { status: 'unknown' })
    else if (lookup.endStatus) update(run, { status: lookup.endStatus })
  }

  watch([() => monitor.taskRuns, () => monitor.unknownTaskRunIds], () => {
    const checked = new Set<string>(monitor.unknownTaskRunIds)
    for (const taskRun of monitor.taskRuns) {
      checked.add(taskRun.taskRunId)
      const run = runs.value.find(
        ({ taskRunId }) => taskRunId === taskRun.taskRunId,
      )
      if (!run) continue
      const { status, dispatchTimestamp, completionTimestamp } = taskRun
      update(run, { status, dispatchTimestamp, completionTimestamp })
    }
    for (const run of runs.value) {
      if (run.taskRunId && monitor.unknownTaskRunIds.includes(run.taskRunId)) {
        update(run, { status: 'unknown' })
      }
    }
    if (uncheckedTaskRunIds.value.some((id) => checked.has(id))) {
      uncheckedTaskRunIds.value = uncheckedTaskRunIds.value.filter(
        (id) => !checked.has(id),
      )
    }
  })

  const rows = computed(() => runs.value.filter((run) => !run.isHidden))

  /** Since when it is not known how a run is doing, if that is so */
  function getFailingSince(run: WhatIfRun): number | undefined {
    if (hasEnded(run)) return undefined
    return run.taskRunId
      ? monitor.failingSince
      : monitor.lookups[run.taskId]?.failingSince
  }

  /**
   * @param values what was filled in, see `isSent`.
   */
  function add(run: WhatIfRun, values: string): void {
    const others = runs.value.filter((other) => other.taskId !== run.taskId)
    const all = [run, ...others]
    runs.value = [
      ...all.filter((item) => !item.isHidden).slice(0, MAX_ROWS),
      ...all.filter((item) => item.isHidden).slice(0, 1),
    ]
    lastSent.value = { values, taskId: run.taskId }
    const { taskId, name, timeZeroTimestamp } = run
    monitor.followByTaskId(taskId, { name, timeZeroTimestamp })
  }

  /** Only from the list: the message at the end of the run still comes. */
  function remove(taskId: string): void {
    runs.value = runs.value.filter((run) => run.taskId !== taskId)
  }

  function setUnknown(taskId: string): void {
    const run = runs.value.find((item) => item.taskId === taskId)
    if (run) update(run, { status: 'unknown' })
  }

  /** Whether these values were sent last, and not in vain */
  function isSent(values: string): boolean {
    return lastSent.value?.values === values
  }

  return { rows, runs, add, remove, setUnknown, isSent, getFailingSince }
})
