import type { Location } from '@deltares/fews-pi-requests'
import type { FeatureCollection, Geometry } from 'geojson'
import {
  computed,
  onScopeDispose,
  shallowRef,
  toValue,
  watch,
  type MaybeRefOrGetter,
} from 'vue'
import type { LocationThresholdFilter } from '@/lib/map'
import {
  applyCrossingsToFeatures,
  crossingsSignature,
  isOverviewComplete,
  locationsOfLevels,
} from '@/lib/thresholds/mapCrossings'
import { convertGeoJsonToFewsPiLocation } from '@/lib/topology/locations'
import { useWarningLevelsStore } from '@/stores/warningLevels'

interface Options {
  /** The answer of the locations request */
  geojson: MaybeRefOrGetter<FeatureCollection<Geometry, Location>>
  /** The locations are all there: not loading, and no request failed */
  isComplete: MaybeRefOrGetter<boolean>
  /** The node of the map; none for a map that follows no overview */
  nodeId: MaybeRefOrGetter<string | undefined>
  /** Asks for the locations again, keeping the present ones until then */
  refreshLocations: () => void
}

/**
 * The locations of a map with the crossings and the level filter of the
 * thresholds overview, when that shows the node of the map.
 */
export function useMapThresholds(options: Options) {
  const store = useWarningLevelsStore()

  const follows = computed(() => {
    const nodeId = toValue(options.nodeId)
    return nodeId !== undefined && nodeId === store.nodeId
  })

  const isComplete = computed(
    () =>
      follows.value &&
      isOverviewComplete(toValue(options.geojson).features, store.crossings),
  )

  /** A location the overview does not list has no crossing */
  const overviewDecides = computed(
    () =>
      isComplete.value &&
      store.locationCount !== undefined &&
      toValue(options.isComplete),
  )

  let source: FeatureCollection<Geometry, Location> | undefined
  // The same object for as long as nothing differs: the map gets its source
  // again for each new one
  const geojson = computed<FeatureCollection<Geometry, Location>>(
    (previous) => {
      const answer = toValue(options.geojson)
      const features = follows.value
        ? applyCrossingsToFeatures(
            answer.features,
            store.crossings,
            overviewDecides.value,
            store.levelOrder,
          )
        : answer.features
      const isSameAnswer = source === answer
      source = answer
      if (features === answer.features) return answer
      const isUnchanged =
        isSameAnswer &&
        previous?.features.every((feature, index) => {
          const { properties } = features[index]
          return (
            feature.properties.thresholdSeverity ===
              properties.thresholdSeverity &&
            feature.properties.thresholdIconName ===
              properties.thresholdIconName
          )
        })
      return isUnchanged ? previous! : { ...answer, features }
    },
  )

  const locations = computed(() =>
    convertGeoJsonToFewsPiLocation(geojson.value),
  )

  const thresholdFilter = computed<LocationThresholdFilter | undefined>(
    (previous) => {
      if (
        !follows.value ||
        store.selectedWarningLevelIds.length === 0 ||
        store.request.status !== 'ready'
      ) {
        return undefined
      }
      const locationIds = locationsOfLevels(
        toValue(options.geojson).features,
        store.crossings,
        store.selectedWarningLevels,
        overviewDecides.value,
      )
      const isUnchanged =
        previous?.locationIds.length === locationIds.length &&
        locationIds.every((id, index) => id === previous.locationIds[index])
      return isUnchanged ? previous : { locationIds }
    },
  )

  // Where the overview is not complete it cannot say that a crossing has ended,
  // so the locations are asked again when the crossings change
  const signature = computed(() =>
    follows.value &&
    store.locationCount !== undefined &&
    toValue(options.isComplete)
      ? crossingsSignature(store.crossings)
      : undefined,
  )
  let seen: { nodeId: string; signature: string } | undefined
  watch(
    signature,
    (value) => {
      if (value === undefined) return
      const nodeId = store.nodeId!
      const isChanged = seen?.nodeId === nodeId && seen.signature !== value
      seen = { nodeId, signature: value }
      if (isChanged && !isComplete.value) options.refreshLocations()
    },
    { immediate: true },
  )

  // The overview marks the locations that are not among these
  const map = Symbol()
  const drawn = shallowRef<ReadonlySet<string>>()
  let isReported = false
  watch(
    () => (follows.value ? drawn.value : undefined),
    (locationIds) => {
      if (!locationIds && !isReported) return
      isReported = !!locationIds
      store.setLocationsOnMap(map, locationIds)
    },
    { immediate: true },
  )
  onScopeDispose(() => {
    if (isReported) store.setLocationsOnMap(map, undefined)
  })

  function setDrawnLocations(locationIds: ReadonlySet<string> | undefined) {
    drawn.value = locationIds
  }

  return { geojson, locations, thresholdFilter, setDrawnLocations }
}
