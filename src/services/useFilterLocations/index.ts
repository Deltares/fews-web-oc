import type { FeatureCollection, Geometry } from 'geojson'
import type { Location, LocationsFilter } from '@deltares/fews-pi-requests'
import type { Ref, MaybeRefOrGetter, ShallowRef } from 'vue'
import { ref, watch, shallowRef, toValue } from 'vue'
import {
  convertGeoJsonToFewsPiLocation,
  fetchLocationsPerFilter,
  mergeLocations,
  type FilterAnswer,
} from '@/lib/topology/locations'

export interface UseFilterLocationsReturn {
  error: Ref<string | undefined>
  locations: ShallowRef<Location[]>
  geojson: ShallowRef<FeatureCollection<Geometry, Location>>
  isReady: Ref<boolean>
  isLoading: Ref<boolean>
  /** When each of the present locations was last answered, in ms */
  answeredAt: ShallowRef<ReadonlyMap<string, number>>
  /**
   * Asks for the same locations again. A filter that does not answer keeps its
   * last locations. Resolves to whether all filters answered.
   */
  refresh: () => Promise<boolean>
  /** The first filter that has the location, undefined when none has it */
  getFilterId: (locationId: string) => string | undefined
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

  const answeredAt = shallowRef<ReadonlyMap<string, number>>(new Map())
  /** The last good answer of each filter, in the order of the filters */
  let answers: (FilterAnswer | undefined)[] = []
  const isReady = ref(false)
  const isLoading = ref(false)
  const error = shallowRef<string | undefined>(undefined)

  function getFilterId(locationId: string) {
    const index = answers.findIndex((answer) =>
      answer?.features.some(
        ({ properties }) => properties.locationId === locationId,
      ),
    )
    return toValue(filterIds)[index]
  }

  function resetState(hasFilters: boolean) {
    geojson.value = emptyFeatureCollection
    locations.value = []
    error.value = undefined
    answeredAt.value = new Map()
    answers = []
    isReady.value = !hasFilters
    isLoading.value = hasFilters
  }

  /** Takes over what the filters answered. Returns whether all of them did. */
  function setAnswers(results: (FilterAnswer['features'] | undefined)[]) {
    const now = Date.now()
    results.forEach((features, index) => {
      if (features) answers[index] = { features, answeredAt: now }
    })
    const isComplete = results.every(Boolean)
    error.value = isComplete ? undefined : 'error-loading'

    const merged = mergeLocations(answers)
    // Not a new object for the same answer, which would redraw the map
    if (JSON.stringify(merged.geojson) !== JSON.stringify(geojson.value)) {
      geojson.value = merged.geojson
      locations.value = convertGeoJsonToFewsPiLocation(merged.geojson)
    }
    answeredAt.value = merged.answeredAt
    return isComplete
  }

  // At most one refresh at a time
  let refreshing:
    | { controller: AbortController; result: Promise<boolean> }
    | undefined

  async function requestAgain(ids: string[], controller: AbortController) {
    try {
      const results = await fetchLocationsPerFilter(
        baseUrl,
        ids,
        toValue(filterOptions),
        controller,
      )
      // Without any answer nothing changes
      if (controller.signal.aborted || !results.some(Boolean)) return false
      return setAnswers(results)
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
      const results = await fetchLocationsPerFilter(
        baseUrl,
        ids,
        options,
        controller,
      )
      if (!signal.aborted) setAnswers(results)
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
    getFilterId,
  }
}
