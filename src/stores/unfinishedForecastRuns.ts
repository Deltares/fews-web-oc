import { TaskStatus as TaskStatusId } from '@deltares/fews-pi-requests'
import { defineStore } from 'pinia'
import { ref, toValue, watch, type MaybeRefOrGetter } from 'vue'
import { useTaskRuns } from '@/services/useTaskRuns'

/**
 * The forecast runs that are pending or running. One request for all
 * displays that want to know whether a newer run is in progress, and only
 * while one of them does.
 */
export const useUnfinishedForecastRunsStore = defineStore(
  'unfinishedForecastRuns',
  () => {
    const users = ref(0)

    const { taskRuns } = useTaskRuns({
      filter: () =>
        users.value > 0
          ? {
              onlyForecasts: true,
              taskRunStatusIds: [TaskStatusId.P, TaskStatusId.R],
            }
          : undefined,
    })

    /**
     * Keeps the task runs loaded while `enabled` is true and the calling
     * component or scope is alive.
     */
    function watchWhile(enabled: MaybeRefOrGetter<boolean>): void {
      watch(
        () => toValue(enabled),
        (isEnabled, _previous, onCleanup) => {
          if (!isEnabled) return
          users.value++
          onCleanup(() => users.value--)
        },
        { immediate: true },
      )
    }

    return { taskRuns, users, watchWhile }
  },
)
