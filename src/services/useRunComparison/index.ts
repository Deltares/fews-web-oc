import {
  computed,
  reactive,
  ref,
  toValue,
  watch,
  type MaybeRefOrGetter,
} from 'vue'
import { useI18n } from 'vue-i18n'
import type { ChartConfig } from '@/lib/charts/types/ChartConfig'
import type { ChartSeries } from '@/lib/charts/types/ChartSeries'
import { getResources } from '@/lib/charts/v5/chartMarks'
import { scanLevel } from '@/lib/charts/v5/levelPassages'
import { getTimeStep, type LoadState } from '@/lib/charts/v5/levelReport'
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
import {
  getLegendRunIndexes,
  getNameWithoutRun,
  getRunIndex,
  getRunKeys,
  type DisplayRun,
} from '@/lib/runs/displayRuns'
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
  /** Whether these are the values of the period that is shown */
  state: LoadState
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
  /** The user asked for the previous run, and the display has it already */
  hasPreviousRun?: MaybeRefOrGetter<boolean>
}

/** A run of the comparison, as it is called in a table or a sentence */
export interface NamedRun {
  /** "[2]", or its T0 without a number */
  name: string
  /** "[2] What-if 28 Dec, 00:00", with its model when the runs differ in that */
  title: string
  /** Of its values; the chart has the button to load failed ones again */
  state: LoadState
}

export type RunComparisonState =
  | {
      type:
        | 'loading'
        | 'noValues'
        | 'noSharedTime'
        | 'otherUnit'
        | 'onlyEnsembles'
    }
  /** With the names of the runs that could not be loaded */
  | { type: 'notLoaded'; run: string }
  | { type: 'two'; runs: NamedRun[]; comparison: RunComparison; unit: string }
  | {
      type: 'several'
      runs: NamedRun[]
      comparison: RunsComparison
      unit: string
      hasOtherModels: boolean
    }

/** Of a run without values only the number is known */
type EntryRun = Omit<DisplayRun, 't0'> & { t0?: Date }

interface Entry {
  key: string
  /** Undefined while it is not loaded, and when that failed */
  series: Series | undefined
  run: EntryRun
  isAdded?: boolean
}

interface Group {
  value: string
  label: string
  item: ChartSeries
  entries: Entry[]
  /** What its series have in common before they are loaded */
  places: Set<string>
}

/** Without values after its own T0 there is no forecast in this period */
function hasForecast({ series, run }: Entry, t0 = 0): boolean {
  const last = scanLevel(series?.data ?? [], Infinity)?.last
  return last !== undefined && last >= Math.max(t0, Number(run.t0 ?? 0))
}

/** Of the runs with values after their T0, as in the comparison itself */
const getLatestT0 = (groups: Group[]): number =>
  Math.max(
    ...groups
      .flatMap(({ entries }) => entries)
      .filter((entry) => hasForecast(entry))
      .map(({ run }) => Number(run.t0 ?? 0)),
  )

/** Whether at least two of the runs have, or can still get, forecast values */
const hasForecasts = ({ entries }: Group, t0: number): boolean =>
  entries.filter((entry) => !entry.series || hasForecast(entry, t0)).length > 1

const canCompare = (item: ChartSeries) =>
  (item.type === 'line' || item.type === 'bar') &&
  item.visibleInPlot !== false &&
  item.dataResources.length === 1

const isLoading = (state: RunComparisonState) =>
  state.type === 'loading' ||
  ('runs' in state && state.runs.some((run) => run.state === 'loading'))

/**
 * The runs of one series beside each other, with the values that the chart has
 * already. Off until the user picks a run or asks for it.
 */
export function useRunComparison(options: RunComparisonOptions) {
  const { t } = useI18n()
  const chosen = ref<string>()
  const wanted = ref<boolean>()
  /** The displays in which the user switched it off */
  const offKeys = reactive(new Set<string>())
  watch(
    () => toValue(options.viewKey),
    () => (chosen.value = undefined),
  )
  // A run that is picked in another display is to be compared again
  watch(
    () => [...toValue(options.pickedRunIds)],
    (picked, before) => {
      const isMore = picked.some((id) => !before.includes(id))
      const isOffHere = offKeys.has(toValue(options.viewKey))
      if (isMore && !isOffHere && wanted.value === false)
        wanted.value = undefined
    },
    { flush: 'sync' },
  )
  watch(
    () => toValue(options.hasPreviousRun),
    (hasPreviousRun) => {
      if (!hasPreviousRun) return
      offKeys.delete(toValue(options.viewKey))
      if (wanted.value === false) wanted.value = undefined
    },
  )
  function toggle() {
    wanted.value = !isOn.value
    if (wanted.value) offKeys.delete(toValue(options.viewKey))
    else offKeys.add(toValue(options.viewKey))
  }

  const getPeriodState = useLoadedPeriods(
    () => toValue(options.status),
    () => toValue(options.status).requestedPeriod,
  )
  function getState(key: string): LoadState {
    const state = getPeriodState(key)
    const isRetrying = toValue(options.status).retryingKeys.includes(key)
    return state === 'failed' && isRetrying ? 'loading' : state
  }

  const getPlace = (item: ChartSeries) =>
    JSON.stringify([
      item.locationId,
      item.type,
      getNameWithoutRun(item, toValue(options.forecastLegend)),
    ])

  /** The series that can be compared, each with its run when that is known */
  const members = computed(() => {
    const resources = toValue(options.series)
    const items = toValue(options.charts).flatMap(({ series }) => series)
    const seriesRuns = getSeriesRuns(
      items,
      createSeriesLookup(resources),
      toValue(options.runs),
      toValue(options.forecastLegend),
    )
    return items.flatMap((item, index) => {
      const seriesRun = seriesRuns[index]
      const [key] = item.dataResources
      if (!seriesRun || !canCompare(item)) return []
      if (getResources(key, resources).some(({ ensemble }) => ensemble))
        return []
      const { key: runKey, run } = seriesRun
      const series: Series | undefined = resources[key]
      return [{ item, key, series, runKey, run }]
    })
  })

  /** By what they are of, only those that are loaded */
  function groupLoaded(): Group[] {
    const found = new Map<string, Group>()
    for (const { item, key, series, run } of members.value) {
      const identity = series?.header.identity
      if (!run || !identity) continue
      const label = getSeriesName(item, toValue(options.series))
      const group = found.get(identity) ?? {
        value: identity,
        label: getNameWithoutIndex(label) || item.id,
        item,
        entries: [],
        places: new Set(),
      }
      found.set(identity, group)
      group.places.add(getPlace(item))
      // A line and its points can be two items for the same values
      if (group.entries.some((entry) => entry.run === run)) continue
      group.entries.push({ key, series, run })
    }
    return [...found.values()]
  }

  /**
   * Only the name says of which series one is that is not loaded. One that is
   * like none can be of each: a run is never left out without a word.
   */
  function addUnloaded(all: Group[]) {
    const legendIndexes = getLegendRunIndexes(toValue(options.forecastLegend))
    for (const { item, key, series, run, runKey } of members.value) {
      const index = getRunIndex(item, legendIndexes)
      // Without a number or a T0 there is no name for the run
      if (series || (!run && index === undefined)) continue
      const same = all.filter(({ places }) => places.has(getPlace(item)))
      const isKnown = same.length > 0 || getState(key) === 'loaded'
      for (const { entries } of isKnown ? same : all) {
        if (entries.some((entry) => entry.run.key === (run?.key ?? runKey)))
          continue
        const unknown = { key: runKey, index, name: '' }
        entries.push({ key, series: undefined, run: run ?? unknown })
      }
    }
  }

  function addPreviousRun(all: Group[], added: AddedRun) {
    const { key, taskRunId, t0, series, sourceKey } = added
    const entries = all
      .map((group) => group.entries)
      .find((entries) => entries.some((entry) => entry.key === sourceKey))
    if (!entries || entries.some(({ run }) => run.taskRunId === taskRunId))
      return
    const { workflowId, name } = entries[0].run
    const run = { key: taskRunId, taskRunId, workflowId, name, t0 }
    entries.push({ key, series, run, isAdded: true })
  }

  const groups = computed<Group[]>(() => {
    if (!toValue(options.enabled)) return []
    const all = groupLoaded()
    addUnloaded(all)
    const added = toValue(options.added)
    if (added) addPreviousRun(all, added)
    return all.filter(({ entries }) => entries.length > 1)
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
    // A run is only known when it has values, a series before that
    const items = toValue(options.charts).flatMap(({ series }) => series)
    return [...toValue(options.runs), ...items].some(
      ({ taskRunId }) => taskRunId && picked.includes(taskRunId),
    )
  })
  const isOn = computed(
    () =>
      isAvailable.value &&
      !offKeys.has(toValue(options.viewKey)) &&
      (wanted.value ?? (hasPicked.value || !!toValue(options.hasPreviousRun))),
  )
  const shown = computed(() => (isOn.value ? groups.value : []))
  // Bars are mostly the rain behind a line, so a line goes first
  const choice = computed(() => {
    // Not a hindcast, as the runs are compared from the latest T0 on
    const t0 = getLatestT0(shown.value)
    const forecasts = shown.value.filter((group) => hasForecasts(group, t0))
    const possible = forecasts.length > 0 ? forecasts : shown.value
    const lines = possible.filter(({ item }) => item.type === 'line')
    const preferred = lines.length > 0 ? lines : possible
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
  const formatDate = useRunDates(() =>
    entries.value.flatMap(({ run: { t0 } }) => (t0 ? { t0 } : [])),
  )
  // A run of which the model is not known says nothing about it
  const hasOtherModels = computed(() => {
    const ids = entries.value.flatMap(({ run }) => run.workflowId ?? [])
    return new Set(ids).size > 1
  })

  function toNamedRun({ run, isAdded }: Entry) {
    const date = run.t0 ? formatDate(run.t0) : ''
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

  function compare(): RunComparisonState | undefined {
    if (!isOn.value) return undefined
    if (!choice.value) return { type: 'onlyEnsembles' }
    const states = entries.value.map(({ key, isAdded }) =>
      isAdded ? toValue(options.added)!.state : getState(key),
    )
    const units = entries.value.flatMap(
      ({ series }) => series?.header.unit ?? [],
    )
    if (new Set(units).size > 1) return { type: 'otherUnit' }
    const { item } = choice.value
    const values = entries.value.map(({ run, series }, index) => ({
      // Without a T0 there are no values either
      t0: run.t0 ?? new Date(0),
      // Those of another period say nothing about this one
      data: states[index] === 'loaded' ? (series?.data ?? []) : [],
      step: series && getTimeStep(series),
    }))
    const runs = entries.value.map((entry, index) => ({
      ...toNamedRun(entry),
      state: states[index],
    }))
    if (values.filter(({ data }) => data.length > 0).length < 2) {
      if (states.includes('loading')) return { type: 'loading' }
      const failed = runs.filter(({ state }) => state === 'failed')
      const names = failed.map(({ name }) => name)
      return names.length > 0
        ? { type: 'notLoaded', run: names.join(', ') }
        : { type: 'noValues' }
    }
    const levels = getUniqueLevels(
      (item.thresholds ?? []).map(({ value, description }) => ({
        value,
        name: description.trim(),
      })),
    )
    // Of the loaded values: after a zoom a run can go on after those
    const period = toValue(options.status).period ?? toValue(options.period)
    const shared = { levels, periodEnd: period?.[1] }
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
    return isLoading(state) && before?.key === key && !isLoading(before.state)
      ? before
      : { key, state }
  })

  return {
    /** Whether a series has more than one run in the display */
    isAvailable,
    isOn,
    toggle,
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
