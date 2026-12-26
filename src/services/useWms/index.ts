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
  toValue,
  watch,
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
import { styleToId } from '@/lib/legend'
import { TimeSeriesData } from '@/lib/timeseries/types/SeriesData'
import { convertFewsPiDateTimeToJsDate } from '@/lib/date'
import { getTimesFromCapabilities } from '@/lib/capabilities'
import type { LayerState } from '@/lib/map/pictureStatus'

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
}

export function useWmsLayerCapabilities(
  baseUrl: string,
  layerName: MaybeRefOrGetter<string>,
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

  const wmsUrl = `${baseUrl}/wms`
  const wmsProvider = new WMSProvider(wmsUrl, {
    transformRequestFn: createTransformRequestFn(),
  })
  const times = ref<Date[]>()
  const timesDefault = ref<Date>()
  const layerCapabilities = ref<Layer>()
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
    const filter: GetCapabilitiesFilter = {
      layers: _layerName,
      importFromExternalDataSource: false,
      onlyHeaders: false,
      forecastCount: 1,
    }

    if (_taskRunId) {
      // @ts-expect-error taskRunId is not yet in the type definition
      filter.taskRunId = _taskRunId
    }

    try {
      const { layers } = await wmsProvider.getCapabilities(filter)
      if (request !== lastRequest) return
      loadedKey = key
      setCapabilities(layers?.find((l) => l.name === _layerName) ?? layers?.[0])
      state.value = 'ready'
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
  }
  provide(WMS_LAYER_CAPABILITIES_KEY, result)
  return result
}

export function useWmsLegend(
  baseUrl: string,
  layerName: MaybeRefOrGetter<string>,
  useDisplayUnits: MaybeRefOrGetter<boolean>,
  colorScaleRange: MaybeRefOrGetter<string | undefined>,
  style: MaybeRefOrGetter<Style>,
  activeStyles: MaybeRefOrGetter<Style[]>,
  onError?: () => void,
): Ref<GetLegendGraphicResponse | undefined> {
  const legendGraphic = ref<GetLegendGraphicResponse>()

  watch(
    [
      () => toValue(layerName),
      () => toValue(useDisplayUnits),
      () => toValue(colorScaleRange),
      () => toValue(style),
      () => toValue(activeStyles),
    ],
    async (
      [layerName, useDisplayUnits, colorScaleRange, style, activeStyles],
      _former,
      onCleanup,
    ) => {
      let isOutdated = false
      onCleanup(() => (isOutdated = true))
      if (layerName === '') {
        legendGraphic.value = undefined
        return
      }

      if (!activeStyles.some((s) => styleToId(s) === styleToId(style))) {
        return
      }

      try {
        const legend = await fetchWmsLegend(
          baseUrl,
          layerName,
          useDisplayUnits,
          colorScaleRange,
          style,
        )
        if (!isOutdated) legendGraphic.value = legend
      } catch (error) {
        console.error('Failed to fetch the legend:', error)
        if (!isOutdated) onError?.()
      }
    },
  )

  return legendGraphic
}

export function useWmsMaxValuesTimeSeries(
  baseUrl: string,
  filter: MaybeRefOrGetter<TimeSeriesGridMaxValuesFilter | undefined>,
) {
  const piProvider = new PiWebserviceProvider(baseUrl, {
    transformRequestFn: createTransformRequestFn(),
  })

  const timeSeries = ref<TimeSeriesData[]>([])
  watchEffect(async () => {
    timeSeries.value = []

    const _filter = toValue(filter)
    if (!_filter) return

    const response = await piProvider.getTimeSeriesGridMaxValues(_filter)
    if (!response?.timeSeries?.length) return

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
