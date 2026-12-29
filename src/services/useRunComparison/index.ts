import { computed, ref, toValue, watch, type MaybeRefOrGetter } from 'vue'
import { useI18n } from 'vue-i18n'
import type { ChartConfig } from '@/lib/charts/types/ChartConfig'
import type { ChartSeries } from '@/lib/charts/types/ChartSeries'
import { getResources } from '@/lib/charts/v5/chartMarks'
import { getTimeStep } from '@/lib/charts/v5/levelReport'
import {
  compareRuns,
  getUniqueLevels,
  type RunComparison,
} from '@/lib/charts/v5/runComparison'
import {
  compareManyRuns,
  type RunsComparison,
} from '@/lib/charts/v5/runsComparison'
import { useLoadedPeriods } from '@/lib/charts/v5/useLoadedPeriods'
import { getRunKeys, type DisplayRun } from '@/lib/runs/displayRuns'
import { getNameWithoutIndex } from '@/lib/runs/previousRun'
import { getSeriesRuns } from '@/lib/runs/seriesRuns'
import {
  createSeriesLookup,
  getSeriesName,
  getSeriesUnit,
} from '@/lib/series/seriesHeaderName'
import type { SeriesLoadStatus } from '@/lib/timeseries/loadStatus'
import type { Series } from '@/lib/timeseries/timeSeries'
import { useRunDates } from '@/services/useRunStyles'

/** The run that is added to one of the series, see `usePreviousRun` */
export interface AddedRun {
  taskRunId: string
  t0: Date
  /** The key of the series that it is of, and that of its own values */
  sourceKey: string
  key: string
  series: Series
}

export interface RunComparisonOptions {
  /** The chart is shown, by the engine that draws the runs */
  enabled: MaybeRefOrGetter<boolean>
  /** Changes with another display or location */
  viewKey: MaybeRefOrGetter<string>
  /** The charts that are shown */
  charts: MaybeRefOrGetter<readonly ChartConfig[]>
  runs: MaybeRefOrGetter<readonly DisplayRun[]>
  /** The runs that the user picked: the comparison is on with one of these */
  pickedRunIds: MaybeRefOrGetter<readonly string[]>
  forecastLegend: MaybeRefOrGetter<string | undefined>
  series: MaybeRefOrGetter<Record<string, Series>>
  status: MaybeRefOrGetter<SeriesLoadStatus>
  period: MaybeRefOrGetter<[Date, Date] | undefined>
  added: MaybeRefOrGetter<AddedRun | undefined>
}

/** A run of the comparison, as it is called in a table or a sentence */
export interface NamedRun {
  /** "[2]", or its T0 without a number */
  name: string
  /** "[2] What-if 28 Dec, 00:00", with its model when the runs differ in that */
  title: string
  /** Its values could not be loaded; the chart has the button to try again */
  isFailed: boolean
}

export type RunComparisonState =
  | {
      type:
        | 'loading'
        | 'noValues'
        | 'notLoaded'
        | 'noSharedTime'
        | 'otherUnit'
        | 'onlyEnsembles'
    }
  | { type: 'two'; runs: NamedRun[]; comparison: RunComparison; unit: string }
  | {
      type: 'several'
      runs: NamedRun[]
      comparison: RunsComparison
      unit: string
      hasOtherModels: boolean
    }

interface Entry {
  key: string
  series: Series
  run: DisplayRun
  isAdded?: boolean
}

interface Group {
  value: string
  label: string
  item: ChartSeries
  entries: Entry[]
}

const canCompare = (item: ChartSeries) =>
  (item.type === 'line' || item.type === 'bar') &&
  item.visibleInPlot !== false &&
  item.dataResources.length === 1

/**
 * The runs of one series beside each other, with the values that the chart has
 * already. Off until the user picks a run or asks for it.
 */
export function useRunComparison(options: RunComparisonOptions) {
  const { t } = useI18n()
  const chosen = ref<string>()
  const wanted = ref<boolean>()
  watch(
    () => toValue(options.viewKey),
    () => (chosen.value = undefined),
  )

  const groups = computed<Group[]>(() => {
    if (!toValue(options.enabled)) return []
    const added = toValue(options.added)
    const resources = toValue(options.series)
    const items = toValue(options.charts).flatMap(({ series }) => series)
    const seriesRuns = getSeriesRuns(
      items,
      createSeriesLookup(resources),
      toValue(options.runs),
      toValue(options.forecastLegend),
    )
    const found = new Map<string, Group>()
    for (const [index, item] of items.entries()) {
      const [key] = item.dataResources
      const series = resources[key]
      const identity = series?.header.identity
      const run = seriesRuns[index]?.run
      if (!canCompare(item) || !identity || !run || series.ensemble) continue
      const label = getNameWithoutIndex(getSeriesName(item, resources))
      const group = found.get(identity) ?? {
        value: identity,
        label: label || item.id,
        item,
        entries: [],
      }
      found.set(identity, group)
      // A line and its points can be two items for the same values
      if (group.entries.some((entry) => entry.run === run)) continue
      group.entries.push({ key, series, run })
    }
    for (const { entries } of found.values()) {
      if (!added || !entries.some(({ key }) => key === added.sourceKey))
        continue
      if (entries.some(({ run }) => run.taskRunId === added.taskRunId)) continue
      const { workflowId, name } = entries[0].run
      const { key, taskRunId, t0, series } = added
      const run = { key: taskRunId, taskRunId, workflowId, name, t0 }
      entries.push({ key, series, run, isAdded: true })
    }
    return [...found.values()].filter(({ entries }) => entries.length > 1)
  })

  /** The runs of which the display has ensembles */
  const ensembleRuns = computed(() => {
    if (!toValue(options.enabled)) return new Set<string>()
    const items = toValue(options.charts).flatMap(({ series }) => series)
    const keys = getRunKeys(items, toValue(options.forecastLegend))
    const found = keys.filter((_, index) =>
      getResources(items[index].dataResources[0], toValue(options.series)).some(
        ({ ensemble }) => ensemble,
      ),
    )
    return new Set(found.filter((key) => key !== undefined))
  })
  /** More than one run in the display: "Previous run" by itself has its own */
  const isAvailable = computed(
    () =>
      ensembleRuns.value.size > 1 ||
      groups.value.some(
        ({ entries }) => entries.filter(({ isAdded }) => !isAdded).length > 1,
      ),
  )
  const hasPicked = computed(() => {
    const picked = toValue(options.pickedRunIds)
    return toValue(options.runs).some(
      ({ taskRunId }) => taskRunId && picked.includes(taskRunId),
    )
  })
  const isOn = computed(
    () => isAvailable.value && (wanted.value ?? hasPicked.value),
  )
  const shown = computed(() => (isOn.value ? groups.value : []))
  // Bars are mostly the rain behind a line, so a line goes first
  const choice = computed(() => {
    const lines = shown.value.filter(({ item }) => item.type === 'line')
    const preferred = lines.length > 0 ? lines : shown.value
    return (
      shown.value.find(({ value }) => value === chosen.value) ??
      preferred.find(({ item }) => item.thresholds?.length) ??
      preferred.at(0)
    )
  })
  const entries = computed(() =>
    (choice.value?.entries ?? []).toSorted(
      (a, b) => (a.run.index ?? Infinity) - (b.run.index ?? Infinity) || 0,
    ),
  )
  const formatDate = useRunDates(() => entries.value.map(({ run }) => run))
  // A run of which the model is not known says nothing about it
  const hasOtherModels = computed(() => {
    const ids = entries.value.flatMap(({ run }) => run.workflowId ?? [])
    return new Set(ids).size > 1
  })

  function toNamedRun({ run, isAdded }: Entry) {
    const date = formatDate(run.t0)
    const number = run.index === undefined ? '' : `[${run.index}]`
    const own = isAdded ? t('previousRun.show') : number
    return {
      name: own || t('runLine.t0', { date }),
      title: [
        own,
        run.isWhatIf ? t('runNotice.whatIf') : '',
        date,
        hasOtherModels.value ? run.name : '',
      ]
        .filter(Boolean)
        .join(' '),
    }
  }

  const getState = useLoadedPeriods(
    () => toValue(options.status),
    () => toValue(options.status).requestedPeriod,
  )
  function compare(): RunComparisonState | undefined {
    if (!isOn.value) return undefined
    if (!choice.value) return { type: 'onlyEnsembles' }
    const states = entries.value.map(({ key, isAdded }) =>
      isAdded ? 'loaded' : getState(key),
    )
    if (states.includes('loading')) return { type: 'loading' }
    const units = entries.value.map(({ series }) => series.header.unit)
    if (new Set(units).size > 1) return { type: 'otherUnit' }
    const { item } = choice.value
    const values = entries.value.map(({ run, series }, index) => ({
      t0: run.t0,
      // Those of another period say nothing about this one
      data: states[index] === 'failed' ? [] : (series.data ?? []),
      step: getTimeStep(series),
    }))
    if (values.filter(({ data }) => data.length > 0).length < 2)
      return { type: states.includes('failed') ? 'notLoaded' : 'noValues' }
    const levels = getUniqueLevels(
      (item.thresholds ?? []).map(({ value, description }) => ({
        value,
        name: description.trim(),
      })),
    )
    const shared = { levels, periodEnd: toValue(options.period)?.[1] }
    const runs = entries.value.map((entry, index) => ({
      ...toNamedRun(entry),
      isFailed: states[index] === 'failed',
    }))
    const unit = getSeriesUnit(item, toValue(options.series))
    if (values.length === 2) {
      const [current, previous] = values
      const comparison = compareRuns({ current, previous, ...shared })
      return comparison
        ? { type: 'two', runs, comparison, unit }
        : { type: 'noSharedTime' }
    }
    const comparison = compareManyRuns({ runs: values, ...shared })
    return comparison
      ? {
          type: 'several',
          runs,
          comparison,
          unit,
          hasOtherModels: hasOtherModels.value,
        }
      : { type: 'noSharedTime' }
  }
  /** The last one stays while the same runs load over another period */
  const compared = computed<
    { key: string; state: RunComparisonState } | undefined
  >((before) => {
    const state = compare()
    if (!state) return undefined
    const key = JSON.stringify([
      choice.value?.value,
      entries.value.map((entry) => entry.run.key),
    ])
    return state.type === 'loading' && before?.key === key
      ? before
      : { key, state }
  })

  return {
    /** Whether a series has more than one run in the display */
    isAvailable,
    isOn,
    toggle: () => (wanted.value = !isOn.value),
    choices: computed(() =>
      shown.value.map(({ value, label }) => ({ value, label })),
    ),
    choice: computed({
      get: () => choice.value?.value,
      set: (value) => (chosen.value = value),
    }),
    /** The key of the series of the first run, for the previous run of it */
    sourceKey: computed(() => entries.value.at(0)?.key),
    hasEnsembles: computed(() => ensembleRuns.value.size > 0),
    state: computed(() => compared.value?.state),
  }
}
