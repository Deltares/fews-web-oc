import { tryOnScopeDispose } from '@vueuse/core'
import {
  computed,
  getCurrentInstance,
  onActivated,
  onDeactivated,
  toValue,
  useId,
  watch,
  type MaybeRefOrGetter,
  type Ref,
} from 'vue'
import { useI18n } from 'vue-i18n'
import type { ChartRunMark } from '@/lib/charts/types/TimeSeriesChartProps'
import type { DisplayConfig } from '@/lib/display/DisplayConfig'
import {
  countRunIndexes,
  expectsDisplayRuns,
  findNewerRun,
  getDisplayRuns,
  getDisplayTaskRunIds,
  getReplacedRunIds,
  type DisplayRun,
} from '@/lib/runs/displayRuns'
import { getMissingPicks } from '@/lib/runs/missingPicks'
import {
  formatRunSummary,
  formatRunDate,
  replaceRunsInForecastLegend,
} from '@/lib/runs/format'
import type { Series } from '@/lib/timeseries/timeSeries'
import { useSidePanelControl } from '@/services/useSidePanelControl'
import { useTaskRuns } from '@/services/useTaskRuns'
import { useAvailableWorkflowsStore } from '@/stores/availableWorkflows'
import { useShownRunsStore, type CurrentRunOfChart } from '@/stores/shownRuns'
import { useSystemTimeStore } from '@/stores/systemTime'
import { useTaskRunsStore } from '@/stores/taskRuns'
import { useUnfinishedForecastRunsStore } from '@/stores/unfinishedForecastRuns'

/**
 * The runs of the series of a time series display, for the run line, the T0
 * marks in the charts and the legend tooltip.
 *
 * Uses the forecast date of the loaded series and the task run ids of the
 * display. The task runs of those ids are fetched in one request for the
 * display, which is repeated like other task run requests, so a run that is
 * no longer current is shown as such. Until that request has answered, and
 * when it fails, the task runs of the task run store give the name and T0
 * of a run, but not whether it is current. Whether a newer run is in
 * progress comes from one request that all displays share, and only when the
 * task overview panel can be opened.
 *
 * @param config the display configuration.
 * @param resources the loaded series of the tab that is shown.
 * @param loading whether those series are still being loaded.
 */
export function useDisplayRuns(
  config: MaybeRefOrGetter<DisplayConfig | undefined>,
  resources: MaybeRefOrGetter<Record<string, Series>>,
  loading: MaybeRefOrGetter<boolean> = false,
) {
  const { t, locale } = useI18n()
  const taskRunsStore = useTaskRunsStore()
  const workflowsStore = useAvailableWorkflowsStore()
  const systemTime = useSystemTimeStore()
  const sidePanels = useSidePanelControl()

  // The age is in whole minutes, so the line need not follow every second
  const now = computed<Date>((previous) => {
    const minute = Math.floor(systemTime.systemTime.getTime() / 60_000)
    return previous?.getTime() === minute * 60_000
      ? previous
      : new Date(minute * 60_000)
  })

  const series = computed(
    () => toValue(config)?.subplots.flatMap((subplot) => subplot.series) ?? [],
  )
  const runsInput = computed(() => ({
    series: series.value,
    resources: toValue(resources),
    taskRunIds: toValue(config)?.taskRunIds,
    forecastLegend: toValue(config)?.forecastLegend,
    requests: toValue(config)?.requests,
  }))
  const expectsRuns = computed(() =>
    expectsDisplayRuns(series.value, toValue(config)?.forecastLegend),
  )
  // Sorted, so the same ids in another order are not a new request
  const taskRunIds = computed<string[]>((previous) => {
    const ids = expectsRuns.value
      ? getDisplayTaskRunIds(runsInput.value).toSorted((a, b) =>
          a.localeCompare(b),
        )
      : []
    return previous?.join() === ids.join() ? previous : ids
  })

  const storedTaskRuns = computed(() => [
    ...taskRunsStore.currentTaskRuns,
    ...taskRunsStore.selectedTaskRuns,
  ])
  // Always the task runs of the display itself: the store has the runs
  // someone selected or that were current when it was filled, and nothing
  // keeps those up to date for this display
  const { taskRuns: fetchedTaskRuns, hasLoaded: hasFetchedTaskRuns } =
    useTaskRuns({
      filter: () =>
        taskRunIds.value.length > 0
          ? { taskRunIds: taskRunIds.value }
          : undefined,
    })
  const taskRuns = computed(() =>
    hasFetchedTaskRuns.value ? fetchedTaskRuns.value : storedTaskRuns.value,
  )
  // Of the picked runs among them
  watch(fetchedTaskRuns, (answer) => taskRunsStore.renewTaskRuns(answer), {
    immediate: true,
  })

  // Another display can have the same node, plot and title, so its requests
  // and task runs are part of what it is
  const displayKey = computed(() => {
    const display = toValue(config)
    const requests = series.value.flatMap((item) => item.dataResources)
    return [
      display?.nodeId,
      display?.plotId,
      display?.id,
      ...requests,
      ...taskRunIds.value,
    ].join('|')
  })
  // Keeps the runs of a display while its series are loaded again, e.g. for
  // another period, so the line does not go empty in between
  const resolved = computed<{ key: string; runs: DisplayRun[] }>((previous) => {
    const key = displayKey.value
    if (!expectsRuns.value) return { key, runs: [] }
    const next = getDisplayRuns({
      ...runsInput.value,
      taskRuns: taskRuns.value,
      // The store is not kept up to date for this display: whether a run
      // is current only comes from the request of the display itself
      hasStatus: hasFetchedTaskRuns.value,
      knownTaskRuns: storedTaskRuns.value,
      workflowName: (workflowId) => workflowsStore.byId(workflowId)?.name,
    })
    if (next.length === 0 && toValue(loading) && previous?.key === key) {
      return previous
    }
    return { key, runs: next }
  })
  const runs = computed(() => resolved.value.runs)
  /**
   * The runs of the display of which series can be of a newer run by now. One
   * with other series that still have its T0 is also in `runs`.
   */
  const replacedRunIds = computed(() =>
    getReplacedRunIds({ ...runsInput.value, taskRuns: taskRuns.value }),
  )
  /** The display has series of more than one run index. */
  const severalRuns = computed(
    () => countRunIndexes(series.value, toValue(config)?.forecastLegend) > 1,
  )

  /**
   * Whether to show the run line: also while the series of a display with
   * runs are loading, so the display does not move when they arrive.
   */
  const showRunLine = computed(
    () => runs.value.length > 0 || (expectsRuns.value && toValue(loading)),
  )

  const canOpenTaskOverview = computed(() => sidePanels.canOpen('taskOverview'))
  const unfinishedRuns = useUnfinishedForecastRunsStore()
  unfinishedRuns.watchWhile(
    () =>
      canOpenTaskOverview.value &&
      runs.value.some((run) => run.workflowId !== undefined),
  )
  const newerRun = computed(() => {
    if (!canOpenTaskOverview.value) return null
    const taskRun = findNewerRun(runs.value, unfinishedRuns.taskRuns)
    if (!taskRun) return null
    return {
      hint: t('runLine.newerRunInProgressHint', {
        name:
          workflowsStore.byId(taskRun.workflowId)?.name ?? taskRun.workflowId,
        date: formatRunDate(new Date(taskRun.timeZeroTimestamp), locale.value),
      }),
    }
  })

  function openTaskOverview(): void {
    sidePanels.open('taskOverview')
  }

  /** The forecast legend of the backend, with the known runs written out. */
  const forecastLegend = computed(() =>
    replaceRunsInForecastLegend(
      toValue(config)?.forecastLegend,
      runs.value,
      (run) => formatRunSummary(run, t, locale.value),
    ),
  )

  /** T0 of all runs; the chart gives those that are close one label */
  const runMarks = computed<ChartRunMark[]>(() => {
    const withIndex = runs.value.length > 1 || severalRuns.value
    return runs.value.map((run) => ({
      id: run.key,
      time: run.t0,
      index: run.index,
      label:
        withIndex && run.index !== undefined
          ? `${t('runLine.t0Mark')} [${run.index}]`
          : t('runLine.t0Mark'),
    }))
  })

  // The panel with the picked runs and the map give a run the number of the
  // charts
  const numbers = computed(() => {
    if (runs.value.length < 2 && !severalRuns.value) return []
    return runs.value.flatMap(({ taskRunId, index }) =>
      taskRunId && index !== undefined ? [[taskRunId, index] as const] : [],
    )
  })
  /** Also one that was replaced since: it is still what the charts show */
  const currentRuns = computed(() =>
    runs.value.flatMap(({ taskRunId, name, t0, index, isCurrent }) =>
      taskRunId && (isCurrent !== false || index === 1)
        ? { taskRunId, name, t0 }
        : [],
    ),
  )
  usePublishedRuns(numbers, currentRuns)

  /** The picks that the display shows nothing of */
  const missingPicks = computed(() =>
    getMissingPicks(toValue(config), {
      known: taskRunsStore.selectedTaskRuns,
      unknown: taskRunsStore.unknownPicks,
    }),
  )

  return {
    runs,
    missingPicks,
    replacedRunIds,
    severalRuns,
    runMarks,
    showRunLine,
    now,
    newerRun,
    openTaskOverview,
    forecastLegend,
  }
}

/** For as long as the chart is on the page */
function usePublishedRuns(
  numbers: Readonly<Ref<(readonly [string, number])[]>>,
  currentRuns: Readonly<Ref<CurrentRunOfChart[]>>,
): void {
  const store = useShownRunsStore()
  const id = useId()
  function publish() {
    store.setRuns(id ?? '', numbers.value)
    store.setCurrentRuns(id ?? '', currentRuns.value)
  }
  function withdraw() {
    store.setRuns(id ?? '', [])
    store.setCurrentRuns(id ?? '', [])
  }
  watch([numbers, currentRuns], publish, { immediate: true })
  if (getCurrentInstance()) {
    onActivated(publish)
    onDeactivated(withdraw)
  }
  tryOnScopeDispose(withdraw)
}
