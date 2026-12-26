import type { FeatureCollection, Geometry } from 'geojson'
import type { Location, LocationsFilter } from '@deltares/fews-pi-requests'
import type { Ref, MaybeRefOrGetter, ShallowRef } from 'vue'
import { ref, watch, shallowRef, toValue } from 'vue'
import {
  convertGeoJsonToFewsPiLocation,
  fetchLocationsAsGeoJson,
} from '@/lib/topology/locations'

export interface UseFilterLocationsReturn {
  error: Ref<string | undefined>
  locations: ShallowRef<Location[]>
  geojson: ShallowRef<FeatureCollection<Geometry, Location>>
  isReady: Ref<boolean>
  isLoading: Ref<boolean>
  /** When the present locations were last answered; none without an answer */
  answeredAt: ShallowRef<Date | undefined>
  /**
   * Asks for the same locations again. The present ones stay until there is an
   * answer of all filters. Resolves to whether there was one.
   */
  refresh: () => Promise<boolean>
}

const emptyFeatureCollection: FeatureCollection<Geometry, Location> = {
  type: 'FeatureCollection',
  features: [],
}

export function useFilterLocations(
  baseUrl: string,
  filterIds: MaybeRefOrGetter<string[]>,
  filterOptions?: MaybeRefOrGetter<Partial<LocationsFilter>>,
): UseFilterLocationsReturn {
  const geojson = shallowRef<
    GeoJSON.FeatureCollection<GeoJSON.Geometry, Location>
  >(emptyFeatureCollection)

  const locations = shallowRef<Location[]>([])

  const answeredAt = shallowRef<Date>()
  const isReady = ref(false)
  const isLoading = ref(false)
  const error = shallowRef<string | undefined>(undefined)

  function resetState(hasFilters: boolean) {
    geojson.value = emptyFeatureCollection
    locations.value = []
    error.value = undefined
    answeredAt.value = undefined
    isReady.value = !hasFilters
    isLoading.value = hasFilters
  }

  function setResult(result: FeatureCollection<Geometry, Location>) {
    geojson.value = result
    locations.value = convertGeoJsonToFewsPiLocation(result)
  }

  // At most one refresh at a time
  let refreshing:
    { controller: AbortController; result: Promise<boolean> } | undefined

  async function requestAgain(ids: string[], controller: AbortController) {
    let hasFailed = false
    try {
      const result = await fetchLocationsAsGeoJson(
        baseUrl,
        ids,
        toValue(filterOptions),
        controller,
        () => (hasFailed = true),
      )
      if (controller.signal.aborted || hasFailed) return false
      // Not a new object for the same answer, which would redraw the map
      if (JSON.stringify(result) !== JSON.stringify(geojson.value)) {
        setResult(result)
      }
      error.value = undefined
      answeredAt.value = new Date()
      return true
    } catch {
      return false
    }
  }

  function refresh(): Promise<boolean> {
    const ids = toValue(filterIds)
    if (!isReady.value || ids.length === 0) return Promise.resolve(false)
    if (refreshing) return refreshing.result
    const controller = new AbortController()
    const result = requestAgain(ids, controller).finally(() => {
      if (refreshing?.controller === controller) refreshing = undefined
    })
    refreshing = { controller, result }
    return result
  }

  function cancelRefresh() {
    refreshing?.controller.abort()
    refreshing = undefined
  }

  async function loadLocations(
    ids: string[],
    options: Partial<LocationsFilter> | undefined,
    controller: AbortController,
  ) {
    const { signal } = controller
    try {
      const result = await fetchLocationsAsGeoJson(
        baseUrl,
        ids,
        options,
        controller,
        () => (error.value = 'error-loading'),
      )
      if (signal.aborted) return

      setResult(result)
      answeredAt.value = new Date()
    } catch {
      if (!signal.aborted) error.value = 'error-loading'
    } finally {
      if (!signal.aborted) {
        isLoading.value = false
        isReady.value = true
      }
    }
  }

  watch(
    () => JSON.stringify([toValue(filterIds), toValue(filterOptions)]),
    (_filters, _previousFilters, onCleanup) => {
      const ids = toValue(filterIds)
      const options = toValue(filterOptions)
      const controller = new AbortController()
      onCleanup(() => {
        controller.abort()
        cancelRefresh()
      })

      resetState(ids.length > 0)
      if (ids.length === 0) return
      return loadLocations(ids, options, controller)
    },
    { immediate: true },
  )

  return {
    locations,
    geojson,
    isReady,
    isLoading,
    error,
    answeredAt,
    refresh,
  }
}
