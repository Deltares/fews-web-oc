import {
  usePiTaskRuns,
  type UsePiTaskRunsOptions,
  type UsePiTaskRunsReturn,
} from '@deltares/fews-web-oc-composables'
import { computed, type ComputedRef } from 'vue'
import { getTaskRunWebserviceOptions } from '@/lib/requests/taskRunWebserviceOptions'
import { convertFewsPiTaskRunToTaskRun, type TaskRun } from '@/lib/taskruns'
import { configManager } from '@/services/application-config'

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
  const { taskRuns: rawTaskRuns, ...requestState } = usePiTaskRuns({
    ...options,
    webservice: options.webservice ?? {
      ...getTaskRunWebserviceOptions(),
      maxUrlLength: configManager.get('VITE_FEWS_WEBSERVICES_MAX_URL_LENGTH'),
      explodeQueryParameters: configManager.get(
        'VITE_FEWS_WEBSERVICES_EXPLODE_QUERY_PARAMETERS',
      ),
    },
  })

  const taskRuns = computed(() =>
    rawTaskRuns.value.map((taskRun) => convertFewsPiTaskRunToTaskRun(taskRun)),
  )

  return {
    ...requestState,
    taskRuns,
  }
}
