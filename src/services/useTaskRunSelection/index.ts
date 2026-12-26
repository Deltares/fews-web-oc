import { computed, watch, type Ref } from 'vue'
import { useTaskRunsStore } from '@/stores/taskRuns'

/**
 * Keeps the task run of the map one of those that are picked in the task
 * overview, also while the control for it is not on the page.
 */
export function useTaskRunSelection(taskRunId: Ref<string | undefined>) {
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

  watch(
    taskRuns,
    (newRuns) => {
      if (
        taskRunId.value &&
        !newRuns.some((taskRun) => taskRun.taskRunId === taskRunId.value)
      ) {
        taskRunId.value = newRuns[0]?.taskRunId
      }
    },
    { deep: true },
  )

  let lastSelectedTaskRunId: string | undefined

  /** Off, or on again with the run it had before */
  function toggleTaskRun(): void {
    if (taskRunId.value !== undefined) {
      lastSelectedTaskRunId = taskRunId.value
      taskRunId.value = undefined
      return
    }
    const last = taskRuns.value.find(
      (taskRun) => taskRun.taskRunId === lastSelectedTaskRunId,
    )
    taskRunId.value = (last ?? taskRuns.value[0])?.taskRunId
  }

  return { toggleTaskRun }
}
