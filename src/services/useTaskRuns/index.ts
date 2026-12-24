import {
  usePiTaskRuns,
  type UsePiTaskRunsOptions,
  type UsePiTaskRunsReturn,
} from '@deltares/fews-web-oc-composables'
import { computed, type ComputedRef } from 'vue'
import {
  convertFewsPiTaskRunToTaskRun,
  filterKnownTaskStatus,
  type TaskRun,
} from '@/lib/taskruns'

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
    filterKnownTaskStatus(rawTaskRuns.value).map((taskRun) =>
      convertFewsPiTaskRunToTaskRun(taskRun),
    ),
  )

  return {
    ...requestState,
    taskRuns,
  }
}
