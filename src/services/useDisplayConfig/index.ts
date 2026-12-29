import {
  PiWebserviceProvider,
  TopologyActionFilter,
  type ActionsResponse,
} from '@deltares/fews-pi-requests'
import { computed, ref, toValue, watch } from 'vue'
import type { MaybeRefOrGetter, Ref } from 'vue'
import type { DisplayConfig, DisplayFilter } from '@/lib/display'
import { createTransformRequestFn } from '@/lib/requests/transformRequest.js'
import {
  type Filter,
  isFilterActionsFilter,
  isTimeSeriesGridActionsFilter,
} from '@/lib/filters'
import {
  actionsResponseToDisplayConfig,
  actionsResponseToScalar1DDisplayConfig,
  addFilterPeriodToConfig,
  addIndexToKeys,
} from '@/lib/display'
import { i18n } from '@/plugins/i18n'
import { useTaskRunsStore } from '@/stores/taskRuns'
import { useLoadAlert } from './loadAlert'
import { tryOnScopeDispose } from '@vueuse/core'
import { isEqual } from 'lodash-es'

/**
 * What the loaded config is for, which says what a failure leaves the user
 * without: the display itself, the overview under a chart, which only takes
 * the full period from it, or the vertical profile.
 */
export type DisplayRole = 'display' | 'overview' | 'profile'

/**
 * The texts of a failed request: when what was on screen is gone, and when an
 * earlier choice of runs stays. Without the latter nothing is lost then.
 */
const failureTexts: Record<DisplayRole, { gone: string; kept?: string }> = {
  display: { gone: 'timeSeries.notLoaded', kept: 'timeSeries.picksNotLoaded' },
  overview: { gone: 'timeSeries.fullPeriodNotLoaded' },
  // Of a grid, which has no picked runs
  profile: { gone: 'timeSeries.profileNotLoaded' },
}

export interface UseDisplayConfigReturn {
  displayConfig: Ref<DisplayConfig | null>
  displays: Ref<DisplayConfig[] | null>
  scalar1DDisplayConfig?: Ref<DisplayConfig | null>
  /** An alert says that the last request failed */
  hasFailed: Readonly<Ref<boolean>>
}

/**
 * Create the displays and the display configs of a node and selected time series display.
 *
 * @param baseUrl  url of the FEWS web services.
 * @param filter  filter for the topology actions.
 * @param plotId  number of the plot node of a display group.
 * @param taskRunIds  list of task run ids to filter the actions by.
 * @param role  what the config is for, for the message when it fails.
 * @param isSaid  that the display itself failed, which leaves nothing to say.
 * @returns An object with `displays` and `displayConfig` properties.
 */
export function useDisplayConfig(
  baseUrl: string,
  filter: MaybeRefOrGetter<TopologyActionFilter | undefined>,
  plotId: MaybeRefOrGetter<string | undefined>,
  taskRunIds?: MaybeRefOrGetter<string[]>,
  role: DisplayRole = 'display',
  isSaid?: MaybeRefOrGetter<boolean>,
): UseDisplayConfigReturn {
  const piProvider = new PiWebserviceProvider(baseUrl, {
    transformRequestFn: createTransformRequestFn(),
  })

  const displays = ref<DisplayConfig[] | null>(null)
  const scalar1DDisplayConfig = ref<DisplayConfig | null>(null)

  const hasFailed = watchActions(filter, taskRunIds, role, isSaid, {
    async load(_filter, _taskRunIds) {
      const nodeId = _filter.nodeId
      const taskRunsFilter = {
        ..._filter,
        // TODO: Change this to string.join(',') when the backend is fixed
        taskRunIds: _taskRunIds,
        currentForecastsAlwaysVisible: true,
      }
      const response = await piProvider.getTopologyActions(
        _taskRunIds?.length ? taskRunsFilter : _filter,
      )

      return () => {
        displays.value = withRequest(
          actionsResponseToDisplayConfig(response, nodeId),
          _filter,
          _taskRunIds,
        )
        const scalarDisplays = actionsResponseToScalar1DDisplayConfig(
          response,
          nodeId,
        )
        scalar1DDisplayConfig.value = scalarDisplays[0] ?? null
      }
    },
    clear() {
      displays.value = null
      scalar1DDisplayConfig.value = null
    },
  })

  const displayConfig = computed<DisplayConfig | null>((oldDisplayConfig) => {
    const _plotId = toValue(plotId)
    // Not the old one for a node without displays: that is of another node
    if (!displays.value?.length) return null
    return (
      displays.value.find((d) => d.plotId === _plotId) ??
      oldDisplayConfig ??
      null
    )
  })

  return {
    displays,
    displayConfig,
    scalar1DDisplayConfig,
    hasFailed,
  }
}

/**
 * Create the displays and the display configs for a time series display using filter actions.
 *
 * @param baseUrl The URL of the FEWS web services.
 * @params filter The filter for the actions request.
 * @returns An object with `displays` and `displayConfig` properties.
 */
export function useDisplayConfigFilter(
  baseUrl: string,
  filter: MaybeRefOrGetter<Filter | undefined>,
  taskRunIds?: MaybeRefOrGetter<string[]>,
  role: DisplayRole = 'display',
  isSaid?: MaybeRefOrGetter<boolean>,
): UseDisplayConfigReturn {
  const piProvider = new PiWebserviceProvider(baseUrl, {
    transformRequestFn: createTransformRequestFn(),
  })
  const displayConfig = ref<DisplayConfig | null>(null)
  const displays = ref<DisplayConfig[] | null>(null)
  const scalar1DDisplayConfig = ref<DisplayConfig | null>(null)
  const response = ref<ActionsResponse>()
  /** Of the response; not for a grid, which has no request for another run */
  let responseFilter: DisplayFilter | undefined
  let responsePicks: string[] | undefined

  // A grid has no request for another run, so picks change nothing there
  const picks = () => {
    const _filter = toValue(filter)
    return _filter && isTimeSeriesGridActionsFilter(_filter)
      ? undefined
      : toValue(taskRunIds)
  }

  const hasFailed = watchActions(filter, picks, role, isSaid, {
    async load(_filter, _taskRunIds) {
      if (isFilterActionsFilter(_filter) && _filter.filterId) {
        const taskRunsFilter = {
          ..._filter,
          taskRunIds: _taskRunIds?.join(','),
          currentForecastsAlwaysVisible: true,
        }
        const _response = await piProvider.getFilterActions(
          _taskRunIds?.length ? taskRunsFilter : _filter,
        )
        return () => {
          responseFilter = _filter
          responsePicks = _taskRunIds
          response.value = _response
        }
      }
      if (isTimeSeriesGridActionsFilter(_filter)) {
        const _response = await piProvider.getTimeSeriesGridActions(_filter)
        return () => {
          // Grid actions normally do not return a period, if that is the case,
          // we add the requested period from the filter to the config.
          // This is done to have a default period for necessary for resetting
          // the domain of a chart after zooming in.
          addFilterPeriodToConfig(_response.results, _filter)
          addIndexToKeys(_response.results)
          responseFilter = undefined
          responsePicks = undefined
          response.value = _response
        }
      }
      // Nothing to ask for
      return () => {
        response.value = undefined
      }
    },
    clear() {
      response.value = undefined
    },
  })

  // Use a second watchEffect to not trigger a fetch on these reactive variables
  watch(response, (_reponse) => {
    if (!_reponse) {
      displayConfig.value = null
      displays.value = null
      scalar1DDisplayConfig.value = null
      return
    }

    const _displays = withRequest(
      actionsResponseToDisplayConfig(_reponse, undefined),
      responseFilter,
      responsePicks,
    )
    displays.value = _displays
    displayConfig.value = _displays[0]

    const _scalarDisplays = actionsResponseToScalar1DDisplayConfig(
      _reponse,
      undefined,
    )
    scalar1DDisplayConfig.value = _scalarDisplays[0] ?? null
  })

  const shell = {
    displays,
    displayConfig,
    scalar1DDisplayConfig,
    hasFailed,
  }

  return shell
}

interface ActionsLoader<F> {
  /** Asks FEWS, and gives what puts the answer on screen */
  load: (filter: F, taskRunIds: string[] | undefined) => Promise<() => void>
  /** Takes what is on screen away */
  clear: () => void
}

/**
 * Loads the actions again when the filter or the picked runs change. Only the
 * answer of the last request is used, so a late one for an earlier node,
 * filter or pick never takes its place.
 *
 * When that request fails, the display stays if it is of the same filter, so
 * only the picks differ. Otherwise it goes: it would be read as the data of
 * what was chosen since. The message of the failure goes with the next good
 * answer.
 *
 * As long as FEWS has not said which runs the picks of an address are, nothing
 * is asked for: the display is then asked for once, and not for a run that is
 * gone. What is on screen of another filter goes, as this can take a while.
 *
 * Returns whether the last request left something to say.
 */
function watchActions<F>(
  filter: MaybeRefOrGetter<F | undefined>,
  taskRunIds: MaybeRefOrGetter<string[] | undefined> | undefined,
  role: DisplayRole,
  isSaid: MaybeRefOrGetter<boolean> | undefined,
  { load, clear }: ActionsLoader<F>,
): Readonly<Ref<boolean>> {
  const alert = useLoadAlert()
  /** The message of the last request, if it failed */
  const failure = ref<string>()
  const report = () => {
    if (failure.value && !toValue(isSaid)) alert.tell(failure.value)
    else alert.withdraw()
  }
  watch(() => toValue(isSaid), report)
  function settle(message?: string): void {
    failure.value = message
    report()
  }
  let lastRequest = 0
  /** What was asked for what is on screen */
  let shown: { filter: F; taskRunIds: string[] | undefined } | undefined
  function clearShown(): void {
    clear()
    shown = undefined
  }
  const taskRunsStore = useTaskRunsStore()
  const isWaiting = () =>
    taskRunsStore.isLoadingPicks && toValue(taskRunIds) !== undefined

  watch(
    [() => toValue(filter), () => toValue(taskRunIds), isWaiting],
    async ([_filter, _taskRunIds, _isWaiting]) => {
      const request = ++lastRequest
      if (_filter === undefined) return settle()
      if (_isWaiting) {
        if (!isEqual(shown?.filter, _filter)) clearShown()
        return settle()
      }
      try {
        const show = await load(_filter, _taskRunIds)
        if (request !== lastRequest) return
        show()
        shown = { filter: _filter, taskRunIds: _taskRunIds }
        settle()
      } catch (error) {
        if (request !== lastRequest) return
        console.error('Failed to load the display.', error)
        const isKept = isEqual(shown?.filter, _filter)
        if (!isKept) clearShown()
        // With the same picks too, what is on screen is what was asked
        const isMissing = !isKept || !isEqual(shown?.taskRunIds, _taskRunIds)
        const text = failureTexts[role][isKept ? 'kept' : 'gone']
        settle(isMissing && text ? i18n.global.t(text) : undefined)
      }
    },
    { immediate: true },
  )
  tryOnScopeDispose(() => {
    lastRequest++
    alert.withdraw()
  })
  return computed(() => failure.value !== undefined)
}

/** With what was asked for them */
function withRequest(
  displays: DisplayConfig[],
  filter: DisplayFilter | undefined,
  pickedTaskRunIds: string[] | undefined,
): DisplayConfig[] {
  const picks = pickedTaskRunIds?.length ? { pickedTaskRunIds } : {}
  return displays.map((display) => ({ ...display, filter, ...picks }))
}

export function fetchActions(
  baseUrl: string,
  filter: Filter,
): Promise<ActionsResponse> {
  const piProvider = new PiWebserviceProvider(baseUrl, {
    transformRequestFn: createTransformRequestFn(),
  })

  if (isFilterActionsFilter(filter)) {
    return piProvider.getFilterActions(filter)
  } else if (isTimeSeriesGridActionsFilter(filter)) {
    return piProvider.getTimeSeriesGridActions(filter)
  }
  throw new Error('Invalid filter type')
}
