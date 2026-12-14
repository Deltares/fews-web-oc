import {
  PiWebserviceProvider,
  TopologyActionFilter,
  type ActionsResponse,
  type FilterActionsFilter,
} from '@deltares/fews-pi-requests'
import { computed, ref, toValue, watch } from 'vue'
import type { MaybeRefOrGetter, Ref } from 'vue'
import type { DisplayConfig } from '@/lib/display'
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

  const response = ref<ActionsResponse>()
  const displays = ref<DisplayConfig[] | null>(null)
  const scalar1DDisplayConfig = ref<DisplayConfig | null>(null)

  watch(
    [() => toValue(filter), () => toValue(taskRunIds)],
    async ([_filter, _taskRunIds]) => {
      if (_filter === undefined) return
      const nodeId = _filter.nodeId
      const taskRunsFilter = {
        ..._filter,
        // TODO: Change this to string.join(',') when the backend is fixed
        taskRunIds: _taskRunIds,
        currentForecastsAlwaysVisible: true,
      }
      response.value = await piProvider.getTopologyActions(
        _taskRunIds?.length ? taskRunsFilter : _filter,
      )

      displays.value = actionsResponseToDisplayConfig(response.value, nodeId)
      const scalarDisplays = actionsResponseToScalar1DDisplayConfig(
        response.value,
        nodeId,
      )
      scalar1DDisplayConfig.value = scalarDisplays[0] ?? null
    },
    { immediate: true },
  )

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

  watch(
    [() => toValue(filter), () => toValue(taskRunIds)],
    async ([_filter, _taskRunIds]) => {
      if (_filter === undefined) return
      if (isActionsFilterForLocations(_filter)) {
        const taskRunsFilter = {
          ..._filter,
          taskRunIds: _taskRunIds?.join(','),
          currentForecastsAlwaysVisible: true,
        }
        const _response = await piProvider.getFilterActions(
          _taskRunIds?.length ? taskRunsFilter : _filter,
        )
        response.value = _response
      } else if (isTimeSeriesGridActionsFilter(_filter)) {
        const _response = await piProvider.getTimeSeriesGridActions(_filter)
        // Grid actions normally do not return a period, if that is the case,
        // we add the requested period from the filter to the config.
        // This is done to have a default period for necessary for resetting
        // the domain of a chart after zooming in.
        addFilterPeriodToConfig(_response.results, _filter)
        addIndexToKeys(_response.results)
        response.value = _response
      } else {
        displayConfig.value = null
        displays.value = null
        return
      }
    },
    { immediate: true },
  )

  // Use a second watchEffect to not trigger a fetch on these reactive variables
  watch(response, (_reponse) => {
    if (!_reponse) {
      displayConfig.value = null
      displays.value = null
      scalar1DDisplayConfig.value = null
      return
    }

    const _displays = actionsResponseToDisplayConfig(_reponse, undefined)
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

export function fetchActions(
  baseUrl: string,
  filter: Filter,
): Promise<ActionsResponse> {
  const piProvider = new PiWebserviceProvider(baseUrl, {
    transformRequestFn: createTransformRequestFn(),
  })

  if (isActionsFilterForLocations(filter)) {
    return piProvider.getFilterActions(filter)
  } else if (isTimeSeriesGridActionsFilter(filter)) {
    return piProvider.getTimeSeriesGridActions(filter)
  }
  throw new Error('Invalid filter type')
}

/**
 * Whether a filter requests the actions of a filter or of locations. Without a
 * filterId the locations alone scope the request, e.g. for the locations of a
 * map layer outside a topology node.
 */
function isActionsFilterForLocations(
  filter: Filter,
): filter is FilterActionsFilter {
  if (isFilterActionsFilter(filter)) return true
  if (isTimeSeriesGridActionsFilter(filter)) return false
  return (filter as FilterActionsFilter).locationIds !== undefined
}
