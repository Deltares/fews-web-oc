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
  /**
   * Asks for the same locations again. The present ones stay until there is a
   * complete answer that differs.
   */
  refresh: () => Promise<void>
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

  const isReady = ref(false)
  const isLoading = ref(false)
  const error = shallowRef<string | undefined>(undefined)

  function resetState(hasFilters: boolean) {
    geojson.value = emptyFeatureCollection
    locations.value = []
    error.value = undefined
    isReady.value = !hasFilters
    isLoading.value = hasFilters
  }

  function setResult(result: FeatureCollection<Geometry, Location>) {
    geojson.value = result
    locations.value = convertGeoJsonToFewsPiLocation(result)
  }

  // At most one refresh at a time, and one to follow it
  let refreshing: AbortController | undefined
  let isAskedAgain = false

  async function refresh() {
    const ids = toValue(filterIds)
    if (!isReady.value || ids.length === 0) return
    if (refreshing) {
      isAskedAgain = true
      return
    }
    const own = new AbortController()
    refreshing = own
    do {
      isAskedAgain = false
      try {
        let hasFailed = false
        const result = await fetchLocationsAsGeoJson(
          baseUrl,
          ids,
          toValue(filterOptions),
          own,
          () => (hasFailed = true),
        )
        if (own.signal.aborted) return
        // Not a new object for the same answer, which would redraw the map
        if (
          !hasFailed &&
          JSON.stringify(result) !== JSON.stringify(geojson.value)
        ) {
          error.value = undefined
          setResult(result)
        }
      } catch {
        if (own.signal.aborted) return
      }
    } while (isAskedAgain)
    refreshing = undefined
  }

  function cancelRefresh() {
    refreshing?.abort()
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
    refresh,
  }
}
