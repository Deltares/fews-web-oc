import { sortTasks, TaskRun } from '@/lib/taskruns'
import { isEqual } from 'lodash-es'
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'

export const useTaskRunsStore = defineStore('taskRuns', () => {
  const currentTaskRuns = ref<TaskRun[]>([])
  const selectedTaskRuns = ref<TaskRun[]>([])

  function getTaskRunById(taskRunId: string | undefined) {
    if (!taskRunId) return
    return (
      currentTaskRuns.value.find((tr) => tr.taskRunId === taskRunId) ??
      selectedTaskRuns.value.find((tr) => tr.taskRunId === taskRunId)
    )
  }

  function toggleTaskRun(taskRun: TaskRun) {
    const index = selectedTaskRuns.value.findIndex(
      (tr) => tr.taskRunId === taskRun.taskRunId,
    )
    if (index === -1) {
      selectedTaskRuns.value.push(taskRun)
    } else {
      selectedTaskRuns.value.splice(index, 1)
    }
  }

  /**
   * A picked run that an answer does not hold, while it has another current run
   * of the same workflow, is replaced by that one. What-if runs can be current
   * next to each other.
   */
  function dropReplacedCurrent(taskRuns: TaskRun[]) {
    const ids = new Set(taskRuns.map((run) => run.taskRunId))
    const workflows = new Set(
      taskRuns
        .filter((run) => run.isCurrent && !run.isWhatIf)
        .map((run) => run.workflowId),
    )
    for (const [index, picked] of selectedTaskRuns.value.entries()) {
      const isReplaced =
        picked.isCurrent &&
        !picked.isWhatIf &&
        !ids.has(picked.taskRunId) &&
        workflows.has(picked.workflowId)
      if (isReplaced) {
        selectedTaskRuns.value[index] = { ...picked, isCurrent: false }
      }
    }
  }

  /**
   * A picked run is a copy. Takes over what a newer answer says of it, e.g.
   * that it is no longer current. A copy that says the same is left alone.
   */
  function renewTaskRuns(taskRuns: TaskRun[]) {
    if (selectedTaskRuns.value.length === 0) return
    dropReplacedCurrent(taskRuns)
    for (const taskRun of taskRuns) {
      const index = selectedTaskRuns.value.findIndex(
        (tr) => tr.taskRunId === taskRun.taskRunId,
      )
      if (index === -1) continue
      const picked = selectedTaskRuns.value[index]
      const renewed = {
        ...picked,
        ...taskRun,
        // Not every request looks the scenario up
        whatIfScenario: taskRun.whatIfScenario ?? picked.whatIfScenario,
      }
      if (!isEqual(renewed, picked)) selectedTaskRuns.value[index] = renewed
    }
  }

  function setCurrentTaskRuns(taskRuns: TaskRun[]) {
    currentTaskRuns.value = taskRuns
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

  return {
    currentTaskRuns,
    selectedTaskRuns,
    selectedTaskRunIds,
    sortedCurrentTaskRuns,
    sortedSelectedTaskRuns,
    getTaskRunById,
    renewTaskRuns,
    setCurrentTaskRuns,
    taskRunIsSelected,
    toggleTaskRun,
    clearSelectedTaskRuns,
  }
})
