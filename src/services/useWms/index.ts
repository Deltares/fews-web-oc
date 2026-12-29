import {
  PiWebserviceProvider,
  type TimeSeriesGridMaxValuesFilter,
} from '@deltares/fews-pi-requests'
import {
  BoundingBox,
  GetCapabilitiesFilter,
  GetCapabilitiesResponse,
  Layer,
  WMSProvider,
} from '@deltares/fews-wms-requests'
import {
  inject,
  InjectionKey,
  MaybeRefOrGetter,
  provide,
  ref,
  Ref,
  shallowRef,
  type ShallowRef,
  toValue,
  watchEffect,
} from 'vue'
import { useRefreshCoordinator } from '@/services/useRefreshCoordinator'
// @ts-ignore
import { toWgs84 } from '@turf/projection'
// @ts-ignore
import { point } from '@turf/helpers'
import { LngLatBounds } from 'maplibre-gl'
import type {
  GetLegendGraphicResponse,
  Style,
} from '@deltares/fews-wms-requests'
import { createTransformRequestFn } from '@/lib/requests/transformRequest'
import { TimeSeriesData } from '@/lib/timeseries/types/SeriesData'
import { convertFewsPiDateTimeToJsDate } from '@/lib/date'
import { getTimesFromCapabilities } from '@/lib/capabilities'
import type { LayerState } from '@/lib/map/pictureStatus'
import type { LayerAnswer } from '@/services/useRunOfMap'

const WMS_LAYER_CAPABILITIES_KEY: InjectionKey<UseWmsReturn> = Symbol(
  'wmsLayerCapabilities',
)

export interface UseWmsReturn {
  layerCapabilities: Ref<Layer | undefined>
  times: Ref<Date[] | undefined>
  timesDefault: Ref<Date | undefined>
  refresh: () => Promise<void>
  loading: Ref<boolean>
  /**
   * `loading` for another layer or task run, not when the same one is loaded
   * again; `failed` until a request succeeds, also with the former capabilities
   */
  state: Ref<LayerState>
  /** The last answer, with what was asked for it */
  answer: Readonly<ShallowRef<LayerAnswer | undefined>>
}

/** The capabilities of a layer, of the current run without a task run */
async function fetchWmsLayer(
  baseUrl: string,
  layerName: string,
  taskRunId?: string,
): Promise<Layer | undefined> {
  const wmsProvider = new WMSProvider(`${baseUrl}/wms`, {
    transformRequestFn: createTransformRequestFn(),
  })
  const filter: GetCapabilitiesFilter = {
    layers: layerName,
    importFromExternalDataSource: false,
    onlyHeaders: false,
    forecastCount: 1,
  }
  if (taskRunId) {
    // @ts-expect-error taskRunId is not yet in the type definition
    filter.taskRunId = taskRunId
  }
  const { layers } = await wmsProvider.getCapabilities(filter)
  return layers?.find(({ name }) => name === layerName) ?? layers?.[0]
}

/**
 * @param layerName undefined while it is not clear yet what to ask: the layer
 * is then said to load
 */
export function useWmsLayerCapabilities(
  baseUrl: string,
  layerName: MaybeRefOrGetter<string | undefined>,
  taskRunId: MaybeRefOrGetter<string | undefined>,
  inheritCapabilities = true,
): UseWmsReturn {
  // If a parent component has already provided WMS layer capabilities, use those instead of fetching them again.
  const parent = inject(WMS_LAYER_CAPABILITIES_KEY, undefined)
  if (inheritCapabilities && parent) {
    return parent
  }

  const loading = ref(false)
  const state = ref<LayerState>('ready')

  const times = ref<Date[]>()
  const timesDefault = ref<Date>()
  const layerCapabilities = ref<Layer>()
  const answer = shallowRef<LayerAnswer>()
  // Answers can arrive in another order: only the last request counts
  let lastRequest = 0
  /** The layer and task run that the present capabilities are for */
  let loadedKey: string | undefined
  let requestedKey: string | undefined

  function setCapabilities(layer: Layer | undefined) {
    layerCapabilities.value = layer
    times.value = layer && getTimesFromCapabilities(layer)
    const defaultTime = new Date(layer?.timesDefault ?? '')
    timesDefault.value = Number.isNaN(defaultTime.getTime())
      ? undefined
      : defaultTime
  }

  async function refresh() {
    const request = ++lastRequest
    const _layerName = toValue(layerName)

    const _taskRunId = toValue(taskRunId)
    if (_layerName === undefined) {
      requestedKey = undefined
      state.value = 'loading'
      loading.value = false
      return
    }
    const key = JSON.stringify([_layerName, _taskRunId])
    if (key !== requestedKey) state.value = _layerName ? 'loading' : 'ready'
    requestedKey = key

    if (_layerName === '') {
      loadedKey = key
      setCapabilities(undefined)
      loading.value = false
      return
    }

    loading.value = true
    try {
      const layer = await fetchWmsLayer(baseUrl, _layerName, _taskRunId)
      if (request !== lastRequest) return
      loadedKey = key
      setCapabilities(layer)
      state.value = 'ready'
      answer.value = { layerName: _layerName, taskRunId: _taskRunId, layer }
    } catch (error) {
      console.error(error)
      if (request !== lastRequest) return
      // Those of another layer would be shown as if they are of this one
      if (key !== loadedKey) setCapabilities(undefined)
      state.value = 'failed'
    } finally {
      if (request === lastRequest) loading.value = false
    }
  }

  useRefreshCoordinator(
    async () => {
      if (loading.value) return
      await refresh()
    },
    {
      policies: ['onSystemTick', 'onVisibilityResume'],
    },
  )

  watchEffect(refresh)

  const result = {
    layerCapabilities,
    times,
    timesDefault,
    refresh,
    loading,
    state,
    answer,
  }
  provide(WMS_LAYER_CAPABILITIES_KEY, result)
  return result
}

export function useWmsMaxValuesTimeSeries(
  baseUrl: string,
  filter: MaybeRefOrGetter<TimeSeriesGridMaxValuesFilter | undefined>,
) {
  const piProvider = new PiWebserviceProvider(baseUrl, {
    transformRequestFn: createTransformRequestFn(),
  })

  const timeSeries = ref<TimeSeriesData[]>([])
  watchEffect(async (onCleanup) => {
    timeSeries.value = []
    // An answer to an earlier filter is of another layer or period
    let isStale = false
    onCleanup(() => (isStale = true))

    const _filter = toValue(filter)
    if (!_filter) return

    const response = await piProvider.getTimeSeriesGridMaxValues(_filter)
    if (isStale || !response?.timeSeries?.length) return

    // We will always have only one series of maximum values for a layer.
    const series = response.timeSeries[0]
    if (!series.events) return

    const missingValue = series.header?.missVal ?? ''
    // If we successfully fetched, update the time series to the fetched
    // values.
    timeSeries.value = series.events.map((event) => {
      const date = convertFewsPiDateTimeToJsDate(
        { date: event.date, time: event.time },
        'Z',
      )
      const value = event.value === missingValue ? null : +event.value
      return {
        x: date,
        y: value,
        flag: event.flag,
      }
    })
  })

  return { timeSeries }
}

export function fetchWmsLegend(
  baseUrl: string,
  layerName: string,
  useDisplayUnits: boolean,
  colorScaleRange?: string,
  style?: Style,
): Promise<GetLegendGraphicResponse> {
  const wmsUrl = `${baseUrl}/wms`
  const wmsProvider = new WMSProvider(wmsUrl, {
    transformRequestFn: createTransformRequestFn(),
  })

  try {
    return wmsProvider.getLegendGraphic({
      layers: layerName,
      colorscalerange: colorScaleRange,
      useDisplayUnits: useDisplayUnits,
      style: style?.name,
    })
  } catch (error) {
    console.error(error)
    return Promise.reject(error)
  }
}

export function useWmsCapabilities(
  baseUrl: string,
  filter: GetCapabilitiesFilter,
) {
  const capabilities = ref<GetCapabilitiesResponse>()
  const wmsUrl = `${baseUrl}/wms`
  const wmsProvider = new WMSProvider(wmsUrl, {
    transformRequestFn: createTransformRequestFn(),
  })

  async function loadCapabilities(): Promise<void> {
    try {
      capabilities.value = await wmsProvider.getCapabilities(filter)
    } catch (error) {
      console.error(error)
    }
  }

  void loadCapabilities()

  return { capabilities }
}

export function convertBoundingBoxToLngLatBounds(
  boundingBox: BoundingBox,
): LngLatBounds {
  const crs = boundingBox.crs

  const minx = Number.parseFloat(boundingBox.minx)
  const miny = Number.parseFloat(boundingBox.miny)
  const maxx = Number.parseFloat(boundingBox.maxx)
  const maxy = Number.parseFloat(boundingBox.maxy)

  const p1 = toWgs84(point([minx, miny], { crs: crs }))
  const p2 = toWgs84(point([maxx, maxy], { crs: crs }))
  return new LngLatBounds(
    [p1.geometry.coordinates[0], p1.geometry.coordinates[1]], // sw
    [p2.geometry.coordinates[0], p2.geometry.coordinates[1]], // ne
  )
}
