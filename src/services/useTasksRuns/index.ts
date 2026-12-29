import {
  PiWebserviceProvider,
  TaskStatus as TaskStatusId,
  type TaskRun as FewsPiTaskRun,
  type TaskRunsFilter,
  type WhatIfScenarioDescriptor,
} from '@deltares/fews-pi-requests'
import {
  usePiTaskRuns,
  useRefreshCoordinator,
  type RefreshPolicy,
} from '@deltares/fews-web-oc-composables'
import {
  computed,
  type MaybeRefOrGetter,
  ref,
  shallowRef,
  toValue,
  watch,
} from 'vue'

import {
  convertJSDateToFewsPiParameter,
  convertTimestampToFewsPiParameter,
} from '@/lib/date'
import { RelativePeriod } from '@/lib/period'
import { createTransformRequestFn } from '@/lib/requests/transformRequest'
import {
  convertFewsPiTaskRunToTaskRun,
  filterKnownTaskStatus,
  getTasksOutputTimeRange,
  getWhatIfScenarioId,
  TaskRun,
  TaskStatus,
} from '@/lib/taskruns'

import { configManager } from '../application-config'
import { convertRelativeToAbsolutePeriod } from '@/lib/period/convert'
import { hasEqualIdentity } from '@/lib/auth/identityEquality'
import { systemTimeAuthority } from '@/services/system-time'

const shouldRefreshTaskRuns = ref(false)

// Allow other components to trigger a refresh of the task runs.
export function refreshTaskRuns() {
  shouldRefreshTaskRuns.value = !shouldRefreshTaskRuns.value
}

const DEFAULT_REFRESH_INTERVAL_SECONDS = 15

interface UseTasksRunsOptions {
  userId?: MaybeRefOrGetter<string | null>
  topologyNodeId?: MaybeRefOrGetter<string | undefined>
  includeWhatIfScenario?: MaybeRefOrGetter<boolean>
  refreshIntervalSeconds?: number
  taskRunStatusIds?: MaybeRefOrGetter<string[]>
  statuses?: MaybeRefOrGetter<TaskStatus[]>
}

export function useTasksRuns(
  dispatchPeriod: MaybeRefOrGetter<RelativePeriod | null>,
  workflowIds: MaybeRefOrGetter<string[]>,
  options: UseTasksRunsOptions = {},
) {
  const isConverting = ref(false)
  /** The last answer was a failure; kept while the next request is out */
  const hasFailed = ref(false)
  /** The node of the runs in the list */
  let listNodeId: string | undefined
  /** The period of the runs in the list, and that of the request */
  const listPeriod = shallowRef(toValue(dispatchPeriod))
  let filterPeriod = listPeriod.value
  /** The node of the last answer, which can still be converted */
  let answerNodeId: string | undefined
  const lastUpdatedTimestamp = ref<number | null>(null)
  const allTaskRuns = ref<TaskRun[]>([])
  /** Those of the list as FEWS gives them */
  const listedRuns = shallowRef<FewsPiTaskRun[]>([])
  const filteredTaskRuns = computed<TaskRun[]>(filterTasks)
  const outputStartTime = ref<Date | null>(null)
  const outputEndTime = ref<Date | null>(null)
  const refreshIntervalSeconds =
    options.refreshIntervalSeconds ?? DEFAULT_REFRESH_INTERVAL_SECONDS

  const refreshPolicies: RefreshPolicy[] = [
    'onSystemTick',
    'onVisibilityResume',
    'manual',
  ]
  if (refreshIntervalSeconds > 0) {
    refreshPolicies.push('onInterval')
  }

  // Updated on every fetch, such that a relative dispatch period moves along
  // with the system time.
  const taskRunsFilter = shallowRef<TaskRunsFilter>()
  function updateTaskRunsFilter(): void {
    filterPeriod = toValue(dispatchPeriod)
    taskRunsFilter.value = createTaskRunsFilter(
      toValue(dispatchPeriod),
      toValue(options.topologyNodeId),
      toValue(options.taskRunStatusIds),
    )
  }

  // Refreshing is coordinated here rather than by usePiTaskRuns, as the filter
  // has to be updated before every refresh.
  const piTaskRuns = usePiTaskRuns({
    filter: taskRunsFilter,
    refresh: { policies: [], immediate: false },
  })

  const isLoading = computed(
    () =>
      piTaskRuns.loading.value ||
      piTaskRuns.refreshing.value ||
      isConverting.value,
  )

  let conversionId = 0
  let activeConversion: Promise<void> | null = null
  let lastConvertedRuns: FewsPiTaskRun[] | null = null

  async function convertRawTaskRuns(
    fetchedTaskRuns: FewsPiTaskRun[],
  ): Promise<void> {
    // Both the watcher and fetch() pass on new results; convert them once.
    if (fetchedTaskRuns === lastConvertedRuns) {
      return activeConversion ?? undefined
    }

    const currentConversionId = ++conversionId
    lastConvertedRuns = fetchedTaskRuns
    const nodeId = taskRunsFilter.value?.topologyNodeId
    const period = filterPeriod
    answerNodeId = nodeId
    const _includeWhatIfScenario =
      toValue(options.includeWhatIfScenario) ?? true

    const knownTaskRuns = filterKnownTaskStatus(fetchedTaskRuns)

    const run = (async () => {
      isConverting.value = true
      try {
        let converted: TaskRun[]
        if (
          _includeWhatIfScenario &&
          knownTaskRuns.some((taskRun) => getWhatIfScenarioId(taskRun))
        ) {
          const baseUrl = configManager.get('VITE_FEWS_WEBSERVICES_URL')
          const piProvider = new PiWebserviceProvider(baseUrl, {
            transformRequestFn: createTransformRequestFn(),
          })
          converted = await convertTaskRunsWithWhatIfScenario(
            piProvider,
            knownTaskRuns,
          )
        } else {
          converted = knownTaskRuns.map((fetchedTaskRun) =>
            convertFewsPiTaskRunToTaskRun(fetchedTaskRun, null),
          )
        }

        if (currentConversionId !== conversionId) return

        allTaskRuns.value = converted
        listedRuns.value = knownTaskRuns
        listNodeId = nodeId
        listPeriod.value = period
        hasFailed.value = false

        if (allTaskRuns.value.length > 0) {
          const range = getTasksOutputTimeRange(allTaskRuns.value)
          outputStartTime.value = range.outputStartTime
          outputEndTime.value = range.outputEndTime
        }

        lastUpdatedTimestamp.value = systemTimeAuthority.now().getTime()
      } finally {
        if (currentConversionId === conversionId) {
          isConverting.value = false
        }
      }
    })()

    activeConversion = run
    try {
      await run
    } finally {
      if (activeConversion === run) {
        activeConversion = null
      }
    }
  }

  watch(
    [piTaskRuns.taskRuns, piTaskRuns.hasLoaded],
    ([fetchedTaskRuns, hasLoaded]) => {
      if (!hasLoaded) return
      if (fetchedTaskRuns === lastConvertedRuns) return
      void convertRawTaskRuns(fetchedTaskRuns)
    },
    { immediate: true },
  )

  watch(piTaskRuns.error, (error) => {
    if (!error) return
    hasFailed.value = true
    const nodeId = taskRunsFilter.value?.topologyNodeId
    // An answer for another node, whose scenarios are still looked up
    if (nodeId !== answerNodeId) {
      conversionId++
      isConverting.value = false
    }
    // The list of another node would be read as that of this one
    if (nodeId === listNodeId) return
    allTaskRuns.value = []
    listedRuns.value = []
    lastUpdatedTimestamp.value = null
  })

  async function fetch(): Promise<void> {
    updateTaskRunsFilter()
    await piTaskRuns.fetch()
    if (piTaskRuns.hasLoaded.value) {
      await convertRawTaskRuns(piTaskRuns.taskRuns.value)
    }
  }

  // An explicit refresh must not join a request that is already pending, as its
  // response may not include the latest changes.
  async function refresh(): Promise<void> {
    piTaskRuns.cancel()
    await fetch()
  }

  // A changed filter is fetched by usePiTaskRuns itself.
  watch(
    [
      () => toValue(dispatchPeriod),
      () => toValue(options.topologyNodeId),
      () => toValue(options.taskRunStatusIds),
    ],
    updateTaskRunsFilter,
  )

  watch(shouldRefreshTaskRuns, () => {
    // Failures are exposed through the error state.
    refresh().catch(() => {})
  })

  useRefreshCoordinator(fetch, {
    policies: refreshPolicies,
    intervalMs: refreshIntervalSeconds * 1000,
    immediateCallback: true,
  })

  function filterTasks(): TaskRun[] {
    const _workflowIds = toValue(workflowIds)
    const _statuses = toValue(options.statuses)
    const _userId = toValue(options.userId) ?? null

    const matchesUser = (task: TaskRun) => {
      if (_userId === null) return true
      if (task.userId === null) return false
      return hasEqualIdentity(task.userId, _userId)
    }

    const hasStatus = (task: TaskRun) => {
      if (_statuses === undefined) return true
      return _statuses.includes(task.status)
    }

    return allTaskRuns.value.filter(
      (task) =>
        _workflowIds.includes(task.workflowId) &&
        hasStatus(task) &&
        matchesUser(task),
    )
  }

  return {
    allTaskRuns,
    listedRuns,
    filteredTaskRuns,
    lastUpdatedTimestamp,
    /** Undefined or null for all */
    listPeriod,
    outputStartTime,
    outputEndTime,
    isLoading,
    error: piTaskRuns.error,
    hasFailed,
    fetch: refresh,
  }
}

function createTaskRunsFilter(
  dispatchPeriod?: RelativePeriod | null,
  topologyNodeId?: string,
  taskRunStatusIds?: string[],
): TaskRunsFilter {
  const period = dispatchPeriod
    ? convertRelativeToAbsolutePeriod(dispatchPeriod)
    : undefined
  const startDispatchTime = period
    ? convertTimestampToFewsPiParameter(period.startTimestamp)
    : undefined
  const endDispatchTime = undefined

  const filter: TaskRunsFilter = {
    startDispatchTime,
    endDispatchTime,
    taskRunStatusIds: taskRunStatusIds ?? Object.values(TaskStatusId),
  }

  if (!topologyNodeId) return filter

  return {
    ...filter,
    topologyNodeId,
    forecastCount: 99999,
    startForecastTime: convertJSDateToFewsPiParameter(
      new Date('1900-01-01T00:00:00Z'),
    ),
    endForecastTime: convertJSDateToFewsPiParameter(
      new Date('3000-12-31T23:59:59Z'),
    ),
  }
}

async function convertTaskRunsWithWhatIfScenario(
  piProvider: PiWebserviceProvider,
  fetchedTaskRuns: FewsPiTaskRun[],
): Promise<TaskRun[]> {
  // Convert the fetched task runs to our internal representation, including
  // what-if scenario information if available.
  return Promise.all(
    fetchedTaskRuns.map(async (fetchedTaskRun) => {
      // Note: we cannot fetch this what-if scenario information for multiple
      //       what-if scenario IDs in a single request, as the endpoint does
      //       not support this.
      const whatIfScenario = await fetchWhatIfScenarioForTaskRun(
        piProvider,
        fetchedTaskRun,
      )
      return convertFewsPiTaskRunToTaskRun(fetchedTaskRun, whatIfScenario)
    }),
  )
}

export async function fetchWhatIfScenarioForTaskRun(
  piProvider: PiWebserviceProvider,
  fetchedTaskRun: FewsPiTaskRun,
): Promise<WhatIfScenarioDescriptor | null> {
  const whatIfScenarioId = getWhatIfScenarioId(fetchedTaskRun)

  if (!whatIfScenarioId) return null

  try {
    const response = await piProvider.getWhatIfScenarios({
      // @ts-expect-error  types are not yet properly specified.
      whatIfScenarioId,
    })
    // We should always get a single what-if scenario in the response when we
    // specify the ID.
    return response.whatIfScenarioDescriptors[0] ?? null
  } catch (error) {
    console.warn(
      `Failed to fetch what-if scenario with ID "${whatIfScenarioId}": ${error}`,
    )
    return null
  }
}
