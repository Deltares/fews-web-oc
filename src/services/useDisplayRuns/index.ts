import { computed, toValue, type MaybeRefOrGetter } from 'vue'
import { useI18n } from 'vue-i18n'
import type { ChartRunMark } from '@/lib/charts/types/TimeSeriesChartProps'
import type { DisplayConfig } from '@/lib/display/DisplayConfig'
import {
  expectsDisplayRuns,
  findNewerRun,
  getDisplayRuns,
  getDisplayTaskRunIds,
  selectShownRuns,
  type DisplayRun,
} from '@/lib/runs/displayRuns'
import {
  formatRunSummary,
  formatRunDate,
  replaceRunsInForecastLegend,
} from '@/lib/runs/format'
import type { Series } from '@/lib/timeseries/timeSeries'
import { useSidePanelControl } from '@/services/useSidePanelControl'
import { useTaskRuns } from '@/services/useTaskRuns'
import { useAvailableWorkflowsStore } from '@/stores/availableWorkflows'
import { useSystemTimeStore } from '@/stores/systemTime'
import { useTaskRunsStore } from '@/stores/taskRuns'
import { useUnfinishedForecastRunsStore } from '@/stores/unfinishedForecastRuns'

/**
 * The runs of the series of a time series display, for the run line, the T0
 * marks in the charts and the legend tooltip.
 *
 * Uses what is already loaded: the forecast date of the series, the task run
 * ids of the display and of the time series responses, and the task runs of
 * the task run store. Task runs that are not in the store are fetched in one
 * request for the display. Whether a newer run is in progress comes from one
 * request that all displays share, and only when the task overview panel can
 * be opened.
 *
 * @param config the display configuration.
 * @param resources the loaded series of the display.
 * @param loading whether series are still being loaded.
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
  }))
  const expectsRuns = computed(() => expectsDisplayRuns(series.value))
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
  const { taskRuns: fetchedTaskRuns } = useTaskRuns({
    filter: () => {
      const missing = taskRunIds.value.some(
        (id) =>
          !storedTaskRuns.value.some((taskRun) => taskRun.taskRunId === id),
      )
      return missing ? { taskRunIds: taskRunIds.value } : undefined
    },
  })

  const displayKey = computed(() => {
    const display = toValue(config)
    return `${display?.nodeId}|${display?.plotId}|${display?.id}`
  })
  // Keeps the runs of a display while its series are loaded again, e.g. for
  // another period, so the line does not go empty in between
  const resolved = computed<{ key: string; runs: DisplayRun[] }>((previous) => {
    const key = displayKey.value
    if (!expectsRuns.value) return { key, runs: [] }
    const next = getDisplayRuns({
      ...runsInput.value,
      // The fetched task runs are the newest, so they go first
      taskRuns: [...fetchedTaskRuns.value, ...storedTaskRuns.value],
      workflowName: (workflowId) => workflowsStore.byId(workflowId)?.name,
    })
    if (next.length === 0 && toValue(loading) && previous?.key === key) {
      return previous
    }
    return { key, runs: next }
  })
  const runs = computed(() => resolved.value.runs)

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

  /** T0 of the runs of the run line, so many runs do not fill the chart. */
  const runMarks = computed<ChartRunMark[]>(() => {
    const withIndex = runs.value.length > 1
    return selectShownRuns(runs.value).shown.map((run) => ({
      id: run.key,
      time: run.t0,
      label:
        withIndex && run.index !== undefined
          ? `${t('runLine.t0Mark')} [${run.index}]`
          : t('runLine.t0Mark'),
    }))
  })

  return {
    runs,
    runMarks,
    showRunLine,
    now,
    newerRun,
    openTaskOverview,
    forecastLegend,
  }
}
