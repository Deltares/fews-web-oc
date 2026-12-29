import { sortTasks, TaskRun } from '@/lib/taskruns'
import { isEqual } from 'lodash-es'
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'

export const useTaskRunsStore = defineStore('taskRuns', () => {
  const currentTaskRuns = ref<TaskRun[]>([])
  const selectedTaskRuns = ref<TaskRun[]>([])
  /**
   * Current runs that a map was asked to show. A newer run takes their place
   * among the current ones, while the map keeps them.
   */
  const keptTaskRuns = ref<TaskRun[]>([])
  /** The picks that a map does not go to by itself */
  const idsLeftOffMaps = ref(new Set<string>())
  /** Of a run the previous one, by their ids, as far as that is known */
  const previousRunIds = ref(new Map<string, string>())

  function setPreviousRuns(
    pairs: readonly [taskRunId: string, previousTaskRunId: string][],
  ) {
    for (const [taskRunId, previousTaskRunId] of pairs) {
      previousRunIds.value.set(taskRunId, previousTaskRunId)
    }
  }

  function getTaskRunById(taskRunId: string | undefined) {
    if (!taskRunId) return
    return (
      currentTaskRuns.value.find((tr) => tr.taskRunId === taskRunId) ??
      selectedTaskRuns.value.find((tr) => tr.taskRunId === taskRunId) ??
      keptTaskRuns.value.find((tr) => tr.taskRunId === taskRunId)
    )
  }

  function keepTaskRun(taskRun: TaskRun) {
    const isKept = keptTaskRuns.value.some(
      (tr) => tr.taskRunId === taskRun.taskRunId,
    )
    if (!isKept) keptTaskRuns.value.push({ ...taskRun })
  }

  /**
   * Picks a run or takes it away. With `leaveMaps` no map goes to a new pick:
   * it keeps what it shows.
   */
  function toggleTaskRun(taskRun: TaskRun, { leaveMaps = false } = {}) {
    const index = selectedTaskRuns.value.findIndex(
      (tr) => tr.taskRunId === taskRun.taskRunId,
    )
    idsLeftOffMaps.value.delete(taskRun.taskRunId)
    if (index === -1) {
      if (leaveMaps) idsLeftOffMaps.value.add(taskRun.taskRunId)
      selectedTaskRuns.value.push(taskRun)
    } else {
      selectedTaskRuns.value.splice(index, 1)
    }
  }

  /**
   * A copy that an answer does not hold, while it has another current run of
   * the same workflow, is replaced by that one. What-if runs can be current
   * next to each other.
   */
  function dropReplacedCurrent(copies: TaskRun[], taskRuns: TaskRun[]) {
    const ids = new Set(taskRuns.map((run) => run.taskRunId))
    const workflows = new Set(
      taskRuns
        .filter((run) => run.isCurrent && !run.isWhatIf)
        .map((run) => run.workflowId),
    )
    for (const [index, copy] of copies.entries()) {
      const isReplaced =
        copy.isCurrent &&
        !copy.isWhatIf &&
        !ids.has(copy.taskRunId) &&
        workflows.has(copy.workflowId)
      if (isReplaced) copies[index] = { ...copy, isCurrent: false }
    }
  }

  function renewCopies(copies: TaskRun[], taskRuns: TaskRun[]) {
    if (copies.length === 0) return
    dropReplacedCurrent(copies, taskRuns)
    for (const taskRun of taskRuns) {
      const index = copies.findIndex((tr) => tr.taskRunId === taskRun.taskRunId)
      if (index === -1) continue
      const copy = copies[index]
      const renewed = {
        ...copy,
        ...taskRun,
        // Not every request looks the scenario up
        whatIfScenario: taskRun.whatIfScenario ?? copy.whatIfScenario,
      }
      if (!isEqual(renewed, copy)) copies[index] = renewed
    }
  }

  /**
   * A picked or kept run is a copy. Takes over what a newer answer says of it,
   * e.g. that it is no longer current. A copy that says the same is left alone.
   */
  function renewTaskRuns(taskRuns: TaskRun[]) {
    renewCopies(selectedTaskRuns.value, taskRuns)
    renewCopies(keptTaskRuns.value, taskRuns)
  }

  function setCurrentTaskRuns(taskRuns: TaskRun[]) {
    currentTaskRuns.value = taskRuns
    dropReplacedCurrent(keptTaskRuns.value, taskRuns)
  }

  function taskRunIsSelected(taskRun: TaskRun) {
    return selectedTaskRuns.value.some(
      (tr) => tr.taskRunId === taskRun.taskRunId,
    )
  }

  function clearSelectedTaskRuns() {
    // Avoid unnecessary reactivity
    if (selectedTaskRuns.value.length === 0) return
    selectedTaskRuns.value = []
    idsLeftOffMaps.value.clear()
  }

  const sortedCurrentTaskRuns = computed(() =>
    currentTaskRuns.value.toSorted(sortTasks),
  )

  const sortedSelectedTaskRuns = computed(() =>
    selectedTaskRuns.value.toSorted(sortTasks),
  )

  // The same list while it has the same ids: the charts ask again for another
  const selectedTaskRunIds = computed<string[]>((previous) => {
    const ids = sortedSelectedTaskRuns.value.map((taskRun) => taskRun.taskRunId)
    return previous?.join() === ids.join() ? previous : ids
  })

  /** The picked runs that a map goes to by itself */
  const mapTaskRunIds = computed<string[]>((previous) => {
    const ids = selectedTaskRunIds.value.filter(
      (id) => !idsLeftOffMaps.value.has(id),
    )
    return previous?.join() === ids.join() ? previous : ids
  })

  return {
    currentTaskRuns,
    selectedTaskRuns,
    selectedTaskRunIds,
    mapTaskRunIds,
    previousRunIds,
    setPreviousRuns,
    sortedCurrentTaskRuns,
    sortedSelectedTaskRuns,
    getTaskRunById,
    keepTaskRun,
    renewTaskRuns,
    setCurrentTaskRuns,
    taskRunIsSelected,
    toggleTaskRun,
    clearSelectedTaskRuns,
  }
})
