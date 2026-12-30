import { tryOnScopeDispose } from '@vueuse/core'
import {
  computed,
  onDeactivated,
  ref,
  shallowRef,
  toValue,
  watch,
  type MaybeRefOrGetter,
} from 'vue'
import { useRoute } from 'vue-router'
import type { ChartConfig } from '@/lib/charts/types/ChartConfig'
import type { ChartSeries } from '@/lib/charts/types/ChartSeries'
import { getResources } from '@/lib/charts/v5/chartMarks'
import type { DisplayConfig } from '@/lib/display/DisplayConfig'
import { getViewKey } from '@/lib/display/viewKey'
import { getRunKeys } from '@/lib/runs/displayRuns'
import { getNameWithoutIndex } from '@/lib/runs/previousRun'
import { getSeriesName } from '@/lib/series/seriesHeaderName'
import type { TaskRun } from '@/lib/taskruns'
import type { Series } from '@/lib/timeseries/timeSeries'
import { useTaskRunColorsStore } from '@/stores/taskRunColors'
import { useTaskRunsStore } from '@/stores/taskRuns'
import { findPreviousTaskRun, type NotFound } from './findPreviousTaskRun'

export interface PreviousRunOptions {
  baseUrl: string
  /** The chart is shown, by the engine that draws the runs */
  enabled: MaybeRefOrGetter<boolean>
  config: MaybeRefOrGetter<DisplayConfig>
  /** The charts that are shown */
  charts: MaybeRefOrGetter<readonly ChartConfig[]>
  /** Runs of the display of which the series have a newer run by now */
  replacedRunIds: MaybeRefOrGetter<readonly string[]>
  series: MaybeRefOrGetter<Record<string, Series>>
  /**
   * The user asked for the previous run of the series with this identity, or
   * chose that series
   */
  onAsk: (identity: string | undefined) => void
}

export interface PreviousRunChoice {
  value: string
  label: string
}

/** Why a search picked nothing */
export type PreviousRunAnswer = NotFound | 'failed' | 'newerRun'

/** What is said below the charts, beside the choice of the series */
export type PreviousRunState =
  /** Nothing to say: only the choice of the series */
  | { type: 'choice' }
  /** After "Try again", which the note has and so has to keep */
  | { type: 'searching' }
  | { type: PreviousRunAnswer | 'notInDisplay' }
  | { type: 'notInRun'; series: string }

/** The states that say something in words about what a press gave */
export type PreviousRunMessage = Exclude<
  PreviousRunState,
  { type: 'choice' | 'searching' }
>

const isSeriesOfRun = (item: ChartSeries) =>
  (item.type === 'line' || item.type === 'bar') &&
  item.visibleInPlot !== false &&
  item.dataResources.length === 1

/**
 * "Previous run" picks the previous run of the run of one series, as a tick in
 * the panel with the runs does, and is pressed while that run is picked. Which
 * run is the previous one is only known from a search, so the button is not
 * pressed for a run that was ticked before the first one. A search is stopped in
 * another display, for another series and when a pick is taken away.
 */
export function usePreviousRun(options: PreviousRunOptions) {
  const taskRunsStore = useTaskRunsStore()
  // Without a router in some places that show parts of the app
  const route = useRoute() as ReturnType<typeof useRoute> | undefined
  const chosen = ref<string>()
  /** The user chose the series in the note, which then stays */
  const isChosenInNote = ref(false)
  /** The button was pressed in this display */
  const isPressedHere = ref(false)
  const search = shallowRef<AbortController>()
  const isRetry = ref(false)
  const failure = ref<PreviousRunAnswer>()
  function stop() {
    search.value?.abort()
    search.value = undefined
    failure.value = undefined
  }

  const getIdentity = (item: ChartSeries) =>
    getResources(item.dataResources[0], toValue(options.series))[0]?.header
      .identity
  const getName = (item: ChartSeries) =>
    getSeriesName(item, toValue(options.series)) || `${item.id}`

  /**
   * The series of the runs that the display has by itself: a picked run is one
   * to compare with, so it is not the one that has a previous run.
   */
  const candidates = computed(() => {
    const items = toValue(options.charts).flatMap(({ series }) => series)
    const keys = getRunKeys(items, toValue(options.config).forecastLegend)
    // Not e.g. a measurement, which has the task run of its import
    const ofRuns = items.filter(
      (item, index) =>
        item.taskRunId !== undefined &&
        keys[index] === item.taskRunId &&
        isSeriesOfRun(item),
    )
    // Also a pick that was just taken away, which the display still has
    const picked = new Set([
      ...taskRunsStore.selectedTaskRunIds,
      ...(toValue(options.config).pickedTaskRunIds ?? []),
    ])
    const ofDisplay = ofRuns.filter((item) => !picked.has(item.taskRunId!))
    // A line and its points can be two items for the same values
    return [
      ...new Map(
        (ofDisplay.length > 0 ? ofDisplay : ofRuns).map((item) => [
          item.dataResources[0],
          item,
        ]),
      ).values(),
    ]
  })
  const isAvailable = computed(
    () =>
      toValue(options.enabled) &&
      toValue(options.config).filter !== undefined &&
      candidates.value.length > 0,
  )

  const choices = computed(() => {
    const seen = new Map<string, number>()
    return candidates.value.map((item) => {
      const label = getName(item)
      // The number of a run is another one after a new run
      const key = `${item.locationId}|${getNameWithoutIndex(label)}`
      const count = seen.get(key) ?? 0
      seen.set(key, count + 1)
      return { value: `${key}|${count}`, label, item }
    })
  })
  const hasPickedPrevious = (item: ChartSeries) => {
    const id = taskRunsStore.previousRunIds.get(item.taskRunId!)
    return !!id && taskRunsStore.selectedTaskRunIds.includes(id)
  }
  // Without a choice of the user the one of which the previous run is picked,
  // e.g. after a reload. Else one with levels, as those say what matters. Bars
  // are mostly the rain behind a line, so that goes first, and an ensemble
  // cannot be compared.
  const choice = computed(() => {
    const single = choices.value.filter(({ item }) =>
      getResources(item.dataResources[0], toValue(options.series)).every(
        ({ ensemble }) => !ensemble,
      ),
    )
    const possible = single.length > 0 ? single : choices.value
    const lines = possible.filter(({ item }) => item.type === 'line')
    const preferred = lines.length > 0 ? lines : possible
    return (
      choices.value.find(({ value }) => value === chosen.value) ??
      [...preferred, ...choices.value].find(({ item }) =>
        hasPickedPrevious(item),
      ) ??
      preferred.find(({ item }) => item.thresholds?.length) ??
      preferred.at(0)
    )
  })
  const taskRunId = computed(() => choice.value?.item.taskRunId)
  const isReplaced = computed(() =>
    toValue(options.replacedRunIds).includes(taskRunId.value!),
  )
  /** The picked run that is the previous one */
  const pickedId = computed(() => {
    if (isReplaced.value) return undefined
    const id = taskRunsStore.previousRunIds.get(taskRunId.value!)
    return id && taskRunsStore.selectedTaskRunIds.includes(id) ? id : undefined
  })

  // Another node or plot is chosen before its display is there
  watch(
    [
      () => route?.path,
      () => getViewKey(toValue(options.config)),
      taskRunId,
      chosen,
      () => toValue(options.enabled),
    ],
    stop,
    { flush: 'sync' },
  )
  // What was chosen in the note is of one display
  watch(
    [() => route?.path, () => getViewKey(toValue(options.config))],
    () => {
      chosen.value = undefined
      isChosenInNote.value = false
      isPressedHere.value = false
    },
    { flush: 'sync' },
  )
  // A late answer does not put a pick back after e.g. "Clear"
  watch(
    () => taskRunsStore.selectedTaskRunIds,
    (ids, oldIds) => {
      if (oldIds.every((id) => ids.includes(id))) return
      isChosenInNote.value = false
      if (search.value) stop()
    },
    { flush: 'sync' },
  )
  // Nothing failed for a button that is pressed, e.g. by a tick after a failure
  watch(
    [pickedId, failure],
    () => {
      if (pickedId.value) failure.value = undefined
    },
    { flush: 'sync' },
  )
  onDeactivated(stop)
  tryOnScopeDispose(stop)

  /** As a tick in the panel, but no map goes to it */
  function pick(run: TaskRun) {
    useTaskRunColorsStore().assignColor(run.taskRunId)
    if (taskRunsStore.taskRunIsSelected(run)) return
    taskRunsStore.toggleTaskRun(run, { leaveMaps: true })
  }

  function unpick(id: string) {
    const run = taskRunsStore.getTaskRunById(id)!
    taskRunsStore.toggleTaskRun(run)
    useTaskRunColorsStore().releaseColor(id)
  }

  async function find({ retry = false } = {}) {
    stop()
    isRetry.value = retry
    const item = choice.value?.item
    if (!item) return
    isPressedHere.value = true
    // The previous run of a run that the display does not know
    if (isReplaced.value) {
      failure.value = 'newerRun'
      return
    }
    const controller = new AbortController()
    search.value = controller
    try {
      const found = await findPreviousTaskRun(
        options.baseUrl,
        item.taskRunId!,
        controller,
      )
      if (controller.signal.aborted) return
      if (typeof found === 'string') failure.value = found
      else {
        taskRunsStore.previousRunIds.set(item.taskRunId!, found.taskRunId)
        pick(found)
        options.onAsk(getIdentity(item))
      }
    } catch (error) {
      if (controller.signal.aborted) return
      console.error('The previous run could not be loaded', error)
      failure.value = 'failed'
    }
    search.value = undefined
  }

  /** Stops, takes the pick away, closes an answer, or else searches */
  function toggle() {
    if (search.value) stop()
    else if (pickedId.value) {
      // The series stays for the next press: without the pick another one can
      // be chosen by default
      chosen.value = choice.value!.value
      unpick(pickedId.value)
    } else if (failure.value && failure.value !== 'failed') stop()
    else void find()
  }

  /** Only of a pick that the display was asked with, and that has no series */
  function getMissing(id: string): PreviousRunState | undefined {
    const config = toValue(options.config)
    const items = config.subplots
      .flatMap(({ series }) => series)
      .filter((item) => item.taskRunId === id)
    if (items.length === 0)
      return config.pickedTaskRunIds?.includes(id)
        ? { type: 'notInDisplay' }
        : undefined
    const { item } = choice.value!
    const identity = getIdentity(item)
    const others = items.map(getIdentity)
    const isMissing =
      identity !== undefined &&
      others.every((other) => other !== undefined && other !== identity)
    return isMissing
      ? { type: 'notInRun', series: getNameWithoutIndex(getName(item)) }
      : undefined
  }

  /** Whether the display has series of more than one run of its own */
  const hasChoice = computed(
    () =>
      new Set(candidates.value.map((item) => item.taskRunId)).size > 1 &&
      (isChosenInNote.value ||
        (isPressedHere.value && (!!pickedId.value || !!failure.value))),
  )

  const state = computed<PreviousRunState | undefined>(() => {
    if (!isAvailable.value) return undefined
    if (search.value && isRetry.value) return { type: 'searching' }
    if (failure.value) return { type: failure.value }
    const missing = pickedId.value ? getMissing(pickedId.value) : undefined
    if (missing) return missing
    return hasChoice.value ? { type: 'choice' } : undefined
  })

  return {
    /** Whether there is a series that can have a previous run */
    isAvailable,
    isOn: computed(() => !!pickedId.value),
    isBusy: computed(() => !!search.value),
    toggle,
    retry: () => void find({ retry: true }),
    state,
    /** For readers, who do not get what a note has when it appears */
    message: computed(() => {
      const { value } = state
      return value?.type === 'choice' || value?.type === 'searching'
        ? undefined
        : value
    }),
    /** The series to choose from, when they are of more than one run */
    choices: computed<PreviousRunChoice[]>(() =>
      hasChoice.value
        ? choices.value.map(({ value, label }) => ({ value, label }))
        : [],
    ),
    choice: computed({
      get: () => choice.value?.value,
      set: (value) => {
        chosen.value = value
        isChosenInNote.value = true
        options.onAsk(getIdentity(choice.value!.item))
      },
    }),
    /** Chooses the series with this identity, when it is one to choose */
    chooseSeries: (identity: string) => {
      const same = choices.value.find(
        ({ item }) => getIdentity(item) === identity,
      )
      if (same) chosen.value = same.value
    },
  }
}
