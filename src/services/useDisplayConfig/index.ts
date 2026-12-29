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
import { useAlertsStore } from '@/stores/alerts'
import { tryOnScopeDispose } from '@vueuse/core'
import { isEqual } from 'lodash-es'

export interface UseDisplayConfigReturn {
  displayConfig: Ref<DisplayConfig | null>
  displays: Ref<DisplayConfig[] | null>
  scalar1DDisplayConfig?: Ref<DisplayConfig | null>
}

/**
 * Create the displays and the display configs of a node and selected time series display.
 *
 * @param baseUrl  url of the FEWS web services.
 * @param filter  filter for the topology actions.
 * @param plotId  number of the plot node of a display group.
 * @param taskRunIds  list of task run ids to filter the actions by.
 * @returns An object with `displays` and `displayConfig` properties.
 */
export function useDisplayConfig(
  baseUrl: string,
  filter: MaybeRefOrGetter<TopologyActionFilter | undefined>,
  plotId: MaybeRefOrGetter<string | undefined>,
  taskRunIds?: MaybeRefOrGetter<string[]>,
): UseDisplayConfigReturn {
  const piProvider = new PiWebserviceProvider(baseUrl, {
    transformRequestFn: createTransformRequestFn(),
  })

  const displays = ref<DisplayConfig[] | null>(null)
  const scalar1DDisplayConfig = ref<DisplayConfig | null>(null)

  watchActions(filter, taskRunIds, {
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
        displays.value = withFilter(
          actionsResponseToDisplayConfig(response, nodeId),
          _filter,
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
    if (!displays.value) return null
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

  watchActions(filter, taskRunIds, {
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

    const _displays = withFilter(
      actionsResponseToDisplayConfig(_reponse, undefined),
      responseFilter,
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
 * what was chosen since.
 */
function watchActions<F>(
  filter: MaybeRefOrGetter<F | undefined>,
  taskRunIds: MaybeRefOrGetter<string[]> | undefined,
  { load, clear }: ActionsLoader<F>,
): void {
  const alerts = useAlertsStore()
  let lastRequest = 0
  /** The filter of what is on screen */
  let shownFilter: F | undefined

  watch(
    [() => toValue(filter), () => toValue(taskRunIds)],
    async ([_filter, _taskRunIds]) => {
      const request = ++lastRequest
      if (_filter === undefined) return
      try {
        const show = await load(_filter, _taskRunIds)
        if (request !== lastRequest) return
        show()
        shownFilter = _filter
      } catch (error) {
        if (request !== lastRequest) return
        console.error('Failed to load the display.', error)
        if (!isEqual(shownFilter, _filter)) {
          clear()
          shownFilter = undefined
        }
        // A window asks more than once, and one message says it
        const message = i18n.global.t('timeSeries.notLoaded')
        if (!alerts.alerts.some((alert) => alert.message === message)) {
          alerts.addAlert({ type: 'error', message })
        }
      }
    },
    { immediate: true },
  )
  tryOnScopeDispose(() => lastRequest++)
}

function withFilter(
  displays: DisplayConfig[],
  filter: DisplayFilter | undefined,
): DisplayConfig[] {
  return displays.map((display) => ({ ...display, filter }))
}

/**
 * The displays of a filter with the series of one task run in place of the
 * current ones. The requests of these series only give that run.
 */
export async function fetchDisplaysOfRun(
  baseUrl: string,
  filter: DisplayFilter,
  taskRunId: string,
  controller?: AbortController,
): Promise<DisplayConfig[]> {
  const piProvider = new PiWebserviceProvider(baseUrl, {
    transformRequestFn: createTransformRequestFn({ controller }),
  })
  if ('nodeId' in filter) {
    const response = await piProvider.getTopologyActions({
      ...filter,
      // An array, as in `useDisplayConfig`
      taskRunIds: [taskRunId],
    })
    return actionsResponseToDisplayConfig(response, filter.nodeId)
  }
  const response = await piProvider.getFilterActions({
    ...filter,
    taskRunIds: taskRunId,
  })
  return actionsResponseToDisplayConfig(response, undefined)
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
