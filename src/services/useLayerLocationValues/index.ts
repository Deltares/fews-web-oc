import {
  computed,
  type MaybeRefOrGetter,
  shallowRef,
  toValue,
  watch,
} from 'vue'
import type { Feature, FeatureCollection, Point } from 'geojson'
import {
  DocumentFormat,
  PiWebserviceProvider,
  type Location,
  type TimeSeriesFilter,
} from '@deltares/fews-pi-requests'
import type { Layer } from '@deltares/fews-wms-requests'
import { createTransformRequestFn } from '@/lib/requests/transformRequest'
import { convertFewsPiDateTimeToJsDate } from '@/lib/date'
import { getRelativeStartDateForLabel } from '@/lib/aggregation'

// The FEWS web services accept these parameters, but the types of
// @deltares/fews-pi-requests do not list them yet.
type LayerTimeSeriesFilter = TimeSeriesFilter & {
  layerId: string
  aggregation?: string
}

interface LayerKeyword {
  moduleInstanceId?: string
  parameterId?: string
}

export interface LayerLocationValueProperties {
  locationId: string
  locationName: string
  value: number
  label: string
}

export interface UseLayerLocationValuesOptions {
  /** WMS layer name, equal to the FEWS gridPlotId. */
  layerName: MaybeRefOrGetter<string | undefined>
  /** Locations to label; their lat/lon is the label position. */
  locations: MaybeRefOrGetter<Location[] | undefined>
  layerCapabilities: MaybeRefOrGetter<Layer | undefined>
  /** Times of the date time slider. */
  times: MaybeRefOrGetter<Date[] | undefined>
  selectedDate: MaybeRefOrGetter<Date | undefined>
  /** FEWS aggregation label, e.g. "1 day" or "to Display Time". */
  aggregationLabel: MaybeRefOrGetter<string | undefined>
  taskRunId?: MaybeRefOrGetter<string | undefined>
  useDisplayUnits?: MaybeRefOrGetter<boolean>
  enabled: MaybeRefOrGetter<boolean>
}

type ValuesByLocation = Map<string, Map<number, number>>

const emptyCollection: FeatureCollection<Point, LayerLocationValueProperties> =
  { type: 'FeatureCollection', features: [] }

/**
 * Whether a WMS layer shows scalar series of locations (e.g. polygons),
 * rather than only grids.
 */
export function isLocationLayer(capabilities: Layer | undefined): boolean {
  return capabilities?.onlyGrids === false
}

/**
 * Formats a value for a map label.
 */
export function formatLocationValue(value: number): string {
  return value.toLocaleString(undefined, { maximumFractionDigits: 1 })
}

/**
 * Loads the values of the locations of a WMS layer (a FEWS gridPlot with
 * scalar series), optionally aggregated, and gives the values at the selected
 * date as GeoJSON points for map labels.
 *
 * All slider times are requested at once, so moving the slider is a lookup.
 * For "to Display Time" the web services reference forecast series to T0
 * (like the WMS layer); for series without T0 they reference the end time of
 * the request.
 */
export function useLayerLocationValues(
  baseUrl: string,
  options: UseLayerLocationValuesOptions,
) {
  const provider = new PiWebserviceProvider(baseUrl, {
    transformRequestFn: createTransformRequestFn(),
  })

  const values = shallowRef<ValuesByLocation>(new Map())
  const unit = shallowRef<string>()
  const isLoading = shallowRef(false)
  const error = shallowRef<string>()

  const layerName = computed(() =>
    toValue(options.enabled) &&
    isLocationLayer(toValue(options.layerCapabilities))
      ? toValue(options.layerName)
      : undefined,
  )

  const filter = computed<LayerTimeSeriesFilter | undefined>(() => {
    const name = layerName.value
    const times = toValue(options.times)
    if (!name || !times?.length) return

    const capabilities = toValue(options.layerCapabilities)
    const keywords = (capabilities?.keywordList ?? []) as LayerKeyword[]
    const moduleInstanceIds = unique(keywords.map((k) => k.moduleInstanceId))
    const parameterIds = unique(keywords.map((k) => k.parameterId))

    const aggregation = toValue(options.aggregationLabel)
    const endTime = times[times.length - 1]
    // A rolling aggregation is only returned for times where the whole
    // window lies within the request, so start one window earlier.
    const startTime =
      (aggregation && getRelativeStartDateForLabel(aggregation, times[0])) ||
      times[0]
    const taskRunId = toValue(options.taskRunId)

    return {
      layerId: name,
      documentFormat: DocumentFormat.PI_JSON,
      startTime: startTime.toISOString(),
      endTime: endTime.toISOString(),
      // layerId returns all series of the filter that holds the layer's series,
      // so restrict to the series of this layer.
      ...(moduleInstanceIds.length ? { moduleInstanceIds } : {}),
      ...(parameterIds.length ? { parameterIds } : {}),
      ...(aggregation ? { aggregation } : {}),
      ...(taskRunId ? { taskRunIds: taskRunId } : {}),
      useDisplayUnits: toValue(options.useDisplayUnits) ?? true,
    }
  })

  watch(
    () => JSON.stringify(filter.value),
    async (_key, _old, onCleanup) => {
      const _filter = filter.value
      if (!_filter) {
        values.value = new Map()
        return
      }
      let cancelled = false
      onCleanup(() => (cancelled = true))
      isLoading.value = true
      try {
        const response = await provider.getTimeSeries(_filter)
        if (cancelled) return
        const parsed = parseValues(response.timeSeries ?? [])
        values.value = parsed.values
        unit.value = parsed.unit
        error.value = undefined
      } catch (e) {
        if (cancelled) return
        console.error(`Failed to load values of layer ${_filter.layerId}`, e)
        values.value = new Map()
        error.value = 'error-loading-values'
      } finally {
        if (!cancelled) isLoading.value = false
      }
    },
    { immediate: true },
  )

  const geojson = computed<
    FeatureCollection<Point, LayerLocationValueProperties>
  >(() => {
    const date = toValue(options.selectedDate)
    if (!date || !layerName.value) return emptyCollection

    const time = date.getTime()
    const features: Feature<Point, LayerLocationValueProperties>[] = []
    for (const location of toValue(options.locations) ?? []) {
      const value = values.value.get(location.locationId)?.get(time)
      const lat = Number(location.lat)
      const lon = Number(location.lon)
      if (value === undefined || !Number.isFinite(lat + lon)) continue
      features.push({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [lon, lat] },
        properties: {
          locationId: location.locationId,
          locationName: location.locationName ?? location.locationId,
          value,
          label: formatLocationValue(value),
        },
      })
    }
    return { type: 'FeatureCollection', features }
  })

  return { geojson, values, unit, isLoading, error }
}

function parseValues(
  timeSeries: Awaited<
    ReturnType<PiWebserviceProvider['getTimeSeries']>
  >['timeSeries'] & {},
): { values: ValuesByLocation; unit?: string } {
  const values: ValuesByLocation = new Map()
  let unit: string | undefined
  for (const series of timeSeries) {
    const locationId = series.header?.locationId
    if (!locationId) continue
    unit ??= series.header?.units
    const missingValue = series.header?.missVal
    const byTime = values.get(locationId) ?? new Map<number, number>()
    for (const event of series.events ?? []) {
      if (event.value === missingValue || event.value === undefined) continue
      const value = Number(event.value)
      if (!Number.isFinite(value)) continue
      const date = convertFewsPiDateTimeToJsDate(
        { date: event.date, time: event.time },
        'Z',
      )
      byTime.set(date.getTime(), value)
    }
    values.set(locationId, byTime)
  }
  return { values, unit }
}

function unique(items: (string | undefined)[]): string[] {
  return [...new Set(items.filter((item): item is string => !!item))]
}
