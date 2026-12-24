import {
  usePiTaskRuns,
  type UsePiTaskRunsOptions,
  type UsePiTaskRunsReturn,
} from '@deltares/fews-web-oc-composables'
import { computed, type ComputedRef } from 'vue'
import { convertFewsPiTaskRunToTaskRun, type TaskRun } from '@/lib/taskruns'

export type UseTaskRunsOptions = UsePiTaskRunsOptions

export interface UseTaskRunsReturn extends Omit<
  UsePiTaskRunsReturn,
  'taskRuns'
> {
  taskRuns: ComputedRef<TaskRun[]>
}

export function useTaskRuns(
  options: UseTaskRunsOptions = {},
): UseTaskRunsReturn {
  const { taskRuns: rawTaskRuns, ...requestState } = usePiTaskRuns(options)

  const taskRuns = computed(() =>
    // Skip task runs that cannot be converted, e.g. because of an unknown
    // status, so that they do not hide the other task runs.
    rawTaskRuns.value.flatMap((taskRun) => {
      try {
        return [convertFewsPiTaskRunToTaskRun(taskRun)]
      } catch (error) {
        console.warn(`Failed to convert task run "${taskRun.id}": ${error}`)
        return []
      }
    }),
  )

  return {
    ...requestState,
    taskRuns,
  }
}
