import {
  computed,
  getCurrentInstance,
  getCurrentScope,
  onActivated,
  onDeactivated,
  onScopeDispose,
  watch,
  type Ref,
} from 'vue'
import { useMapRunsStore, type MapOfRuns } from '@/stores/mapRuns'
import { useTaskRunsStore } from '@/stores/taskRuns'
import type { TaskRun } from '@/lib/taskruns'

interface Options extends Pick<
  MapOfRuns,
  'fetchCurrentRun' | 'getTimeZero' | 'isKeptShown'
> {
  /** When the current run is chosen */
  onPickCurrent?: () => void
  /**
   * The next map, also one after a reload, starts with the run of this one.
   * Not for a map of e.g. a report
   */
  isKept?: boolean
  /** The run that the map really shows, when that can be another one */
  getShownId?: () => string | undefined
}

/**
 * Keeps the task run of the map one of those that are picked in the task
 * overview, also while the control for it is not on the page. The panel with
 * the picked runs can choose the run of the map too.
 */
export function useTaskRunSelection(
  taskRunId: Ref<string | undefined>,
  options: Options = {},
) {
  const taskRunsStore = useTaskRunsStore()
  const taskRuns = computed(() => taskRunsStore.sortedSelectedTaskRuns)

  // By itself a map only goes to a first tick, and not away from a run that the
  // user put it on, unless that run is not there. Not to a pick that leaves the
  // maps, see `toggleTaskRun`
  watch(
    () => taskRunsStore.mapTaskRunIds.length,
    (count, oldCount) => {
      const isOnRun =
        taskRunId.value !== undefined &&
        !taskRunsStore.getUnknownPick(taskRunId.value)
      if (count > 0 && oldCount === 0 && !isOnRun) {
        taskRunId.value = taskRunsStore.mapTaskRunIds[0]
      }
    },
  )

  // Without picks there is no control to leave a run with, so the map follows
  // the current run again. With picks only away from a run that no longer is one
  watch(
    [() => taskRunsStore.pickedIds, () => taskRunsStore.unknownPicks],
    ([ids], [oldIds, oldUnknown]) => {
      const chosen = taskRunId.value
      if (!chosen) return
      const isGone = oldIds.includes(chosen) && !ids.includes(chosen)
      if (ids.length === 0 ? oldIds.length === 0 : !isGone) return
      // It showed the current run in place of one that it did not know
      const wasUnknown = oldUnknown.some((pick) => pick.taskRunId === chosen)
      taskRunId.value = wasUnknown ? undefined : taskRunsStore.mapTaskRunIds[0]
    },
  )

  function select(id: string | undefined): void {
    taskRunId.value = id
    const run = taskRunsStore.getTaskRunById(id)
    if (run?.isCurrent) options.onPickCurrent?.()
  }

  addToMaps({
    getTaskRunId: options.getShownId ?? (() => taskRunId.value),
    select,
    fetchCurrentRun: options.fetchCurrentRun,
    getTimeZero: options.getTimeZero,
    isKeptShown: options.isKeptShown,
  })

  // Only a pick is kept by its id: the choice of the current run is one of
  // whichever run is current by then
  function keepForNextMap(): void {
    const id = taskRunId.value
    const isPick = id !== undefined && taskRunsStore.pickedIds.includes(id)
    taskRunsStore.mapRunId = isPick ? id : undefined
  }
  if (options.isKept) {
    watch(taskRunId, keepForNextMap, { flush: 'sync' })
    // Ticked after it was put on the map
    watch(
      () => taskRunsStore.pickedIds,
      (ids, oldIds) => {
        const id = taskRunId.value
        if (id && ids.includes(id) && !oldIds.includes(id)) keepForNextMap()
      },
    )
  }

  /**
   * The run to go back to after switching off. `current` when it was chosen as
   * the current run of its workflow, not as a pick.
   */
  let last: { taskRunId: string; current?: TaskRun } | undefined

  function remember(id: string): void {
    const run = taskRunsStore.getTaskRunById(id)
    const isCurrentChoice =
      !!run?.isCurrent && !taskRunsStore.taskRunIsSelected(run)
    // A newer run takes its place among the current ones, not on the map
    if (isCurrentChoice) taskRunsStore.keepTaskRun(run)
    last = { taskRunId: id, current: isCurrentChoice ? run : undefined }
  }

  // At the moment of choosing: from the panel, the toolbar or elsewhere
  watch(
    taskRunId,
    (id) => {
      if (id !== undefined && id !== last?.taskRunId) remember(id)
    },
    { immediate: true, flush: 'sync' },
  )

  /** The current run of the workflow now, also when it is a newer one */
  function findCurrentOf(chosen: TaskRun): TaskRun | undefined {
    const current = taskRunsStore.sortedCurrentTaskRuns
    const { taskRunId: id, workflowId, isWhatIf } = chosen
    return (
      current.find((run) => run.taskRunId === id) ??
      // What-if runs can be current next to each other
      (isWhatIf
        ? undefined
        : current.find(
            (run) => run.workflowId === workflowId && !run.isWhatIf,
          )) ??
      taskRunsStore.getTaskRunById(id)
    )
  }

  /** The run to show when switched on again */
  function findLast(): string | undefined {
    const found = last?.current
      ? findCurrentOf(last.current)
      : taskRuns.value.find((run) => run.taskRunId === last?.taskRunId)
    return (found ?? taskRuns.value[0])?.taskRunId
  }

  /** Off, or on again with the run it had before */
  function toggleTaskRun(): void {
    const shown = taskRunId.value
    if (shown === undefined) {
      taskRunId.value = findLast()
      return
    }
    // As it is now: ticked since it was chosen it is a pick, and one that is
    // current may not have been known then. A run that was replaced meanwhile
    // stays the choice of the current one
    const run = taskRunsStore.getTaskRunById(shown)
    if (run?.isCurrent || (run && taskRunsStore.taskRunIsSelected(run))) {
      remember(shown)
    }
    taskRunId.value = undefined
  }

  return { toggleTaskRun, select }
}

/** For as long as the map is on the page */
function addToMaps(map: MapOfRuns): void {
  if (!getCurrentScope()) return
  const maps = useMapRunsStore()
  maps.addMap(map)
  if (getCurrentInstance()) {
    onActivated(() => maps.addMap(map))
    onDeactivated(() => maps.removeMap(map))
  }
  onScopeDispose(() => maps.removeMap(map))
}
