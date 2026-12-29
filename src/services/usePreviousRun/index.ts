import {
  computed,
  onDeactivated,
  ref,
  shallowRef,
  toValue,
  watch,
  type MaybeRefOrGetter,
} from 'vue'
import { useI18n } from 'vue-i18n'
import type { ChartConfig } from '@/lib/charts/types/ChartConfig'
import type { ChartSeries } from '@/lib/charts/types/ChartSeries'
import { getResources } from '@/lib/charts/v5/chartMarks'
import { addRunToName } from '@/lib/charts/v5/legend'
import { getTimeStep } from '@/lib/charts/v5/levelReport'
import {
  addPreviousRun,
  type PreviousRunSeries,
} from '@/lib/charts/v5/previousRunSeries'
import {
  compareRuns,
  getUniqueLevels,
  type RunComparison,
} from '@/lib/charts/v5/runComparison'
import type { LoadState } from '@/lib/charts/v5/levelReport'
import { useLoadedPeriods } from '@/lib/charts/v5/useLoadedPeriods'
import type { DisplayConfig } from '@/lib/display/DisplayConfig'
import type { DisplayRun } from '@/lib/runs/displayRuns'
import { formatRunDate } from '@/lib/runs/format'
import { getNameWithoutIndex } from '@/lib/runs/previousRun'
import { getSeriesName, getSeriesUnit } from '@/lib/series/seriesHeaderName'
import type { SeriesLoadStatus } from '@/lib/timeseries/loadStatus'
import type { Series } from '@/lib/timeseries/timeSeries'
import { useDisplayDateFormat } from '@/services/useDisplayDateFormat'
import { useTimeSeries, type TimeSeriesQuery } from '@/services/useTimeSeries'
import type { AddedRun } from '@/services/useRunComparison'
import {
  createPreviousRunFinder,
  type NotFound,
  type PreviousRunQuery,
  type PreviousRunResult,
} from './findSeriesOfPreviousRun'

export interface PreviousRunOptions {
  baseUrl: string
  /** The chart is shown, and it can draw the previous run */
  enabled: MaybeRefOrGetter<boolean>
  config: MaybeRefOrGetter<DisplayConfig>
  /** The charts that are shown */
  charts: MaybeRefOrGetter<readonly ChartConfig[]>
  runs: MaybeRefOrGetter<readonly DisplayRun[]>
  /** Runs of the display of which the series have a newer run by now */
  replacedRunIds: MaybeRefOrGetter<readonly string[]>
  series: MaybeRefOrGetter<Record<string, Series>>
  status: MaybeRefOrGetter<SeriesLoadStatus>
  query: MaybeRefOrGetter<TimeSeriesQuery>
  /** Of the display, for when the query has none */
  period: MaybeRefOrGetter<[Date, Date] | undefined>
}

export interface PreviousRunChoice {
  value: string
  label: string
}

export type PreviousRunState =
  | { type: 'loading' | 'onlyEnsembles' | 'newerRun'; t0?: string }
  /** Which of the runs could not be loaded */
  | { type: 'failed' | 'currentFailed' | 'bothFailed'; t0?: string }
  | { type: NotFound | 'otherUnit' | 'noValues' | 'noSharedTime'; t0?: string }
  /** The user picked that run too, so its values are not asked again */
  | { type: 'alreadyShown'; t0?: string; shownAs: string }
  | { type: 'ready'; t0: string; comparison: RunComparison; unit: string }

interface Choice extends PreviousRunChoice {
  item: ChartSeries
  run: DisplayRun | undefined
}

interface Target extends PreviousRunQuery {
  key: string
  t0: Date
}

/**
 * Other than the id of the plot, which is another one after each answer for a
 * display that FEWS gives none
 */
function getViewKey({ nodeId, title, index, subplots }: DisplayConfig) {
  const locationIds = subplots.flatMap(({ series }) =>
    series.map(({ locationId }) => locationId),
  )
  return JSON.stringify([nodeId, title, index, ...new Set(locationIds)])
}

function getFailure(current: LoadState, previous: LoadState) {
  if (current === 'failed')
    return previous === 'failed' ? 'bothFailed' : 'currentFailed'
  return previous === 'failed' ? 'failed' : undefined
}

const isSeriesOfRun = (item: ChartSeries) =>
  (item.type === 'line' || item.type === 'bar') &&
  item.visibleInPlot !== false &&
  item.dataResources.length === 1 &&
  item.taskRunId !== undefined

/**
 * The previous run of one series of the charts: off until the user asks for it,
 * and off again in another display. Each step is stopped when it is switched
 * off or when the series changes, and what is shown is always that of the
 * series that is chosen now.
 */
export function usePreviousRun(options: PreviousRunOptions) {
  const { t, locale } = useI18n()
  const { d } = useDisplayDateFormat()
  const finder = createPreviousRunFinder(options.baseUrl)

  const isOn = ref(false)
  const chosen = ref<string>()
  const switchOff = () => {
    isOn.value = false
    chosen.value = undefined
  }
  watch(() => getViewKey(toValue(options.config)), switchOff, { flush: 'sync' })
  onDeactivated(switchOff)
  watch(isOn, () => finder.forget(), { flush: 'sync' })

  const candidates = computed(() => {
    const items = toValue(options.charts).flatMap(({ series }) =>
      series.filter(isSeriesOfRun),
    )
    // A line and its points can be two items for the same values
    return [
      ...new Map(items.map((item) => [item.dataResources[0], item])).values(),
    ]
  })
  const isAvailable = computed(
    () =>
      toValue(options.enabled) &&
      toValue(options.config).filter !== undefined &&
      candidates.value.length > 0,
  )
  const isActive = computed(() => isOn.value && isAvailable.value)

  const getLoaded = (item: ChartSeries) =>
    getResources(item.dataResources[0], toValue(options.series))
  const isEnsemble = (item: ChartSeries) =>
    getLoaded(item).some(({ ensemble }) => ensemble)

  const formatT0 = (t0: Date, other: Date) => {
    const format = (date: Date) => d(date, 'shortDateTime')
    // The year or the time zone is what tells them apart
    const needsAll =
      d(t0, 'year') !== d(other, 'year') || format(t0) === format(other)
    const date = needsAll ? formatRunDate(t0, locale.value) : format(t0)
    return t('runLine.t0', { date })
  }

  const choices = computed<Choice[]>(() => {
    if (!isActive.value) return []
    const seen = new Map<string, number>()
    const found = candidates.value
      .filter((item) => !isEnsemble(item))
      .map((item) => {
        const name =
          getSeriesName(item, toValue(options.series)) || `${item.id}`
        // The number of a run is another one after a new run
        const key = `${item.locationId}|${getNameWithoutIndex(name)}`
        const count = seen.get(key) ?? 0
        seen.set(key, count + 1)
        // Its values can be of a newer run, also while its own is in `runs`
        const run = toValue(options.replacedRunIds).includes(item.taskRunId!)
          ? undefined
          : toValue(options.runs).find(
              ({ taskRunId }) => taskRunId === item.taskRunId,
            )
        return { value: `${key}|${count}`, label: name, item, run }
      })
    return found.map((choice) => {
      const isDouble = found.some(
        (other) => other !== choice && other.label === choice.label,
      )
      return isDouble && choice.run
        ? {
            ...choice,
            label: addRunToName(
              choice.label,
              t('runLine.t0', {
                date: formatRunDate(choice.run.t0, locale.value),
              }),
            ),
          }
        : choice
    })
  })
  // Without a choice of the user one with levels, as those say what matters. Bars
  // are mostly the rain behind a line, so that goes first.
  const choice = computed(() => {
    const lines = choices.value.filter(({ item }) => item.type === 'line')
    const preferred = lines.length > 0 ? lines : choices.value
    return (
      choices.value.find(({ value }) => value === chosen.value) ??
      preferred.find(({ item }) => item.thresholds?.length) ??
      preferred.at(0)
    )
  })
  const hasEnsembles = computed(
    () => isActive.value && candidates.value.some(isEnsemble),
  )

  const current = computed(() => {
    const [key] = choice.value?.item.dataResources ?? []
    return key === undefined ? undefined : toValue(options.series)[key]
  })
  const target = computed<Target | undefined>((before) => {
    const { item, run } = choice.value ?? {}
    const identity = current.value?.header.identity
    if (!item?.taskRunId || !run || !identity) return undefined
    const display = toValue(options.config)
    const key = JSON.stringify([
      getViewKey(display),
      display.filter,
      item.taskRunId,
      item.dataResources,
      identity,
    ])
    // The same one as long as it asks the same: the values load each minute
    if (before?.key === key && before.t0.getTime() === run.t0.getTime())
      return before
    return {
      key,
      display,
      item,
      taskRunId: item.taskRunId,
      identity,
      t0: run.t0,
    }
  })

  const answer = shallowRef<{ key: string; result?: PreviousRunResult }>()
  const attempt = ref(0)
  watch(
    [() => target.value?.key, attempt],
    async (_keys, _before, onCleanup) => {
      answer.value = undefined
      const query = target.value
      if (!query) return
      const controller = new AbortController()
      onCleanup(() => controller.abort())
      let result: PreviousRunResult | undefined
      try {
        result = await finder.find(query, controller)
      } catch (error) {
        if (!controller.signal.aborted)
          console.error('The previous run could not be loaded', error)
      }
      if (!controller.signal.aborted) answer.value = { key: query.key, result }
    },
    { immediate: true, flush: 'sync' },
  )
  /** Undefined while it is not there, without `result` when it failed */
  const answered = computed(() =>
    target.value && answer.value?.key === target.value.key
      ? answer.value
      : undefined,
  )
  const found = computed(() => {
    const result = answered.value?.result
    return result?.type === 'found' ? result : undefined
  })

  /** The same series of that run, when the display has it already */
  const shownItem = computed(() =>
    candidates.value.find(
      (item) =>
        item.taskRunId === found.value?.taskRunId &&
        getLoaded(item).some(
          ({ header }) => header.identity === target.value?.identity,
        ),
    ),
  )

  const requests = computed(() =>
    found.value && !shownItem.value
      ? [
          {
            key: `previous-run:${found.value.taskRunId}:${found.value.request}`,
            request: found.value.request,
          },
        ]
      : [],
  )
  const key = computed(() => requests.value.at(0)?.key ?? '')
  // The values of a run that has finished do not change
  const { series, loadStatus } = useTimeSeries(
    requests,
    options.query,
    () => isActive.value && requests.value.length > 0,
    undefined,
    { policies: [] },
  )
  const previous = computed(() => series.value[key.value])

  const getCurrentState = useLoadedPeriods(
    () => toValue(options.status),
    () => toValue(options.status).requestedPeriod,
  )
  const getPreviousState = useLoadedPeriods(
    () => loadStatus.value,
    () => loadStatus.value.requestedPeriod,
  )
  /** A retry is loading, also while the earlier failure is still known */
  function getStates(requestKey: string) {
    const isRetrying = [toValue(options.status), loadStatus.value].some(
      ({ retryingKeys }) =>
        retryingKeys.includes(requestKey) || retryingKeys.includes(key.value),
    )
    const toState = (state: LoadState) =>
      state === 'failed' && isRetrying ? 'loading' : state
    return {
      current: toState(getCurrentState(requestKey)),
      previous: toState(getPreviousState(key.value)),
    }
  }

  const hasSameUnit = computed(
    () => current.value?.header.unit === previous.value?.header.unit,
  )
  const isSameSeries = computed(
    () => previous.value?.header.identity === target.value?.identity,
  )

  const drawn = computed<PreviousRunSeries | undefined>(() => {
    if (!isActive.value || !found.value || !target.value) return undefined
    if (!previous.value?.data?.length) return undefined
    if (!hasSameUnit.value || !isSameSeries.value) return undefined
    const { item, t0 } = target.value
    const name = getSeriesName(item, toValue(options.series)) || item.id
    return {
      item,
      key: key.value,
      taskRunId: found.value.taskRunId,
      currentName: addRunToName(name, formatT0(t0, found.value.t0)),
      previousName: addRunToName(
        getNameWithoutIndex(name),
        t('previousRun.name', { t0: formatT0(found.value.t0, t0) }),
      ),
    }
  })

  /** "[2]", or else the name of its series */
  function getShownName(): string {
    const { taskRunId } = shownItem.value!
    const run = toValue(options.runs).find(
      (other) => other.taskRunId === taskRunId,
    )
    return run?.index === undefined
      ? getSeriesName(shownItem.value!, toValue(options.series))
      : `[${run.index}]`
  }

  function compare(): RunComparison | undefined {
    if (!target.value || !found.value) return undefined
    const { item, t0 } = target.value
    const toRun = (run: Series, time: Date) => ({
      t0: time,
      data: run.data ?? [],
      step: getTimeStep(run),
    })
    return compareRuns({
      current: toRun(current.value!, t0),
      previous: toRun(previous.value, found.value.t0),
      levels: getUniqueLevels(
        (item.thresholds ?? []).map(({ value, description }) => ({
          value,
          name: description.trim(),
        })),
      ),
      periodEnd: (loadStatus.value.period ?? toValue(options.period))?.[1],
    })
  }

  /** Before there are values to compare, or why there are none */
  function getStateBefore(): PreviousRunState['type'] | undefined {
    if (choices.value.length === 0)
      return hasEnsembles.value ? 'onlyEnsembles' : 'noValues'
    if (!target.value) {
      const { dataResources, taskRunId } = choice.value!.item
      const state = getStates(dataResources[0]).current
      if (state === 'failed') return 'currentFailed'
      if (state === 'loading') return state
      if (!current.value) return 'noValues'
      return toValue(options.replacedRunIds).includes(taskRunId!)
        ? 'newerRun'
        : 'unknownRun'
    }
    if (!answered.value) return 'loading'
    return getStateOfAnswer(answered.value.result)
  }

  function getStateOfAnswer(
    result: PreviousRunResult | undefined,
  ): PreviousRunState['type'] | undefined {
    if (!result) return 'failed'
    if (result.type !== 'found') return result.type
    return shownItem.value ? 'alreadyShown' : undefined
  }

  /** The last one stays while the same series load over another period */
  const compared = computed<
    { key: string; state: PreviousRunState } | undefined
  >((before) => {
    if (!isActive.value) return undefined
    const t0 =
      answered.value?.result?.t0 && target.value
        ? formatT0(answered.value.result.t0, target.value.t0)
        : undefined
    const stateKey = JSON.stringify([target.value?.key, key.value, t0])
    const asState = (state: PreviousRunState) => ({ key: stateKey, state })
    const type = getStateBefore()
    if (type === 'alreadyShown')
      return asState({ type, t0, shownAs: getShownName() })
    if (type) return asState({ type, t0 } as PreviousRunState)

    const states = getStates(target.value!.item.dataResources[0])
    const failed = getFailure(states.current, states.previous)
    if (failed) return asState({ type: failed, t0 })
    if (states.current === 'loading' || states.previous === 'loading') {
      return before?.key === stateKey && before.state.type === 'ready'
        ? before
        : asState({ type: 'loading', t0 })
    }
    if (!previous.value?.data?.length || !current.value?.data?.length)
      return asState({ type: 'noValues', t0 })
    if (!isSameSeries.value) return asState({ type: 'notInRun', t0 })
    if (!hasSameUnit.value) return asState({ type: 'otherUnit', t0 })
    const comparison = compare()
    return asState(
      comparison
        ? {
            type: 'ready',
            t0: t0!,
            comparison,
            unit: getSeriesUnit(target.value!.item, toValue(options.series)),
          }
        : { type: 'noSharedTime', t0 },
    )
  })
  const state = computed(() => compared.value?.state)

  function retry() {
    if (answered.value && !answered.value.result) attempt.value++
    loadStatus.value.retry(loadStatus.value.failedKeys)
    const status = toValue(options.status)
    const currentKey = choice.value?.item.dataResources[0]
    if (currentKey && status.failedKeys.includes(currentKey))
      status.retry([currentKey])
  }

  return {
    /** Whether there is a series that can have a previous run */
    isAvailable,
    isOn: computed(() => isActive.value),
    toggle: () => {
      if (isOn.value) switchOff()
      else isOn.value = true
    },
    choices: computed<PreviousRunChoice[]>(() =>
      choices.value.map(({ value, label }) => ({ value, label })),
    ),
    choice: computed({
      get: () => choice.value?.value,
      set: (value) => (chosen.value = value),
    }),
    /** Chooses the series with this key, when it can be chosen */
    chooseSeries: (seriesKey: string) => {
      const same = choices.value.find(
        ({ item }) => item.dataResources[0] === seriesKey,
      )
      if (same) chosen.value = same.value
    },
    hasEnsembles,
    state,
    retry,
    /** The run that is drawn, to compare it with the others of its series */
    added: computed<AddedRun | undefined>(() =>
      drawn.value && found.value
        ? {
            taskRunId: found.value.taskRunId,
            t0: found.value.t0,
            sourceKey: drawn.value.item.dataResources[0],
            key: drawn.value.key,
            series: previous.value,
            state: getStates(drawn.value.item.dataResources[0]).previous,
          }
        : undefined,
    ),
    /** The chart itself as long as there is nothing to add to it */
    addTo: (chart: ChartConfig) =>
      drawn.value ? addPreviousRun(chart, drawn.value) : chart,
    /** The loaded values of the previous run, by the key of its series */
    series: computed<Record<string, Series>>(() =>
      drawn.value ? { [drawn.value.key]: previous.value } : {},
    ),
  }
}
