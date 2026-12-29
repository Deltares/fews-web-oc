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

/**
 * Keeps the task run of the map one of those that are picked in the task
 * overview, also while the control for it is not on the page. The panel with
 * the picked runs can choose the run of the map too.
 *
 * `onPickCurrent` is called when the current run is chosen.
 */
export function useTaskRunSelection(
  taskRunId: Ref<string | undefined>,
  onPickCurrent?: () => void,
) {
  const taskRunsStore = useTaskRunsStore()
  const taskRuns = computed(() => taskRunsStore.sortedSelectedTaskRuns)

  watch(
    () => taskRuns.value.length,
    (count, oldCount) => {
      if (count > 0 && oldCount === 0) {
        taskRunId.value = taskRuns.value[0].taskRunId
      }
    },
  )

  // Only away from a run that was picked and is no longer: the current run
  // that the user chose stays, as long as there are picks to choose from
  watch(
    () => taskRunsStore.selectedTaskRunIds,
    (ids, oldIds) => {
      const shown = taskRunId.value
      if (!shown || ids.includes(shown)) return
      if (ids.length === 0 || oldIds.includes(shown)) taskRunId.value = ids[0]
    },
  )

  function select(id: string): void {
    taskRunId.value = id
    const run = taskRunsStore.getTaskRunById(id)
    if (run?.isCurrent) onPickCurrent?.()
  }

  addToMaps({ getTaskRunId: () => taskRunId.value, select })

  let last: { taskRunId: string; currentOf?: string } | undefined

  /** The run to show when switched on again */
  function findLast(): string | undefined {
    const { picked, current } = {
      picked: taskRuns.value,
      current: taskRunsStore.sortedCurrentTaskRuns,
    }
    const found =
      [...picked, ...current].find(
        (run) => run.taskRunId === last?.taskRunId,
      ) ??
      // The current run can be replaced meanwhile
      current.find((run) => run.workflowId === last?.currentOf)
    return (found ?? picked[0])?.taskRunId
  }

  /** Off, or on again with the run it had before */
  function toggleTaskRun(): void {
    const shown = taskRunId.value
    if (shown === undefined) {
      taskRunId.value = findLast()
      return
    }
    const run = taskRunsStore.getTaskRunById(shown)
    const isCurrentChoice =
      run?.isCurrent && !taskRunsStore.taskRunIsSelected(run)
    last = {
      taskRunId: shown,
      currentOf: isCurrentChoice ? run.workflowId : undefined,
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
