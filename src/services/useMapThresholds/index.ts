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
  overviewClearsOthers,
} from '@/lib/thresholds/mapCrossings'
import { convertGeoJsonToFewsPiLocation } from '@/lib/topology/locations'
import { RESYNC_INTERVAL_MS } from '@/stores/systemTime'
import { useWarningLevelsStore } from '@/stores/warningLevels'

type LocationFeature = GeoJSON.Feature<GeoJSON.Geometry, Location>

interface Options {
  /** The answer of the locations request */
  geojson: MaybeRefOrGetter<FeatureCollection<Geometry, Location>>
  isLoading: MaybeRefOrGetter<boolean>
  /** A request of the present locations failed */
  hasFailed: MaybeRefOrGetter<boolean>
  /** When each of the present locations was last answered, in ms */
  answeredAt: MaybeRefOrGetter<ReadonlyMap<string, number>>
  /** The node of the map; none for a map that follows no overview */
  nodeId: MaybeRefOrGetter<string | undefined>
  /** Whether the map also follows the level filter; not one of a dashboard */
  followsLevels?: boolean
  /** Asks for the locations again, keeping the present ones until then */
  refreshLocations: () => Promise<boolean>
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

  const followsLevels = computed(
    () => follows.value && options.followsLevels !== false,
  )

  const isEachOnMap = computed(
    () =>
      follows.value &&
      isOverviewComplete(toValue(options.geojson).features, store.crossings),
  )

  const isLocationsComplete = computed(
    () => !toValue(options.isLoading) && !toValue(options.hasFailed),
  )

  const clearsOthers = computed(
    () =>
      follows.value &&
      overviewClearsOthers({
        knowsCrossings: store.locationCount !== undefined,
        isEachOnMap: isEachOnMap.value,
        isLocationsComplete: isLocationsComplete.value,
      }),
  )

  // What was last decided about each location, for as long as it has no newer
  // answer
  let last:
    | {
        answer: FeatureCollection<Geometry, Location>
        geojson: FeatureCollection<Geometry, Location>
        decided: Map<string, { answeredAt?: number; feature: LocationFeature }>
      }
    | undefined
  // The same object for as long as nothing differs: the map gets its source
  // again for each new one
  const geojson = computed<FeatureCollection<Geometry, Location>>(() => {
    const answer = toValue(options.geojson)
    const times = toValue(options.answeredAt)
    const previous = last?.answer === answer ? last : undefined
    const isNewer = (locationId: string) =>
      store.request.stale &&
      (times.get(locationId) ?? 0) > (store.request.checkedAt?.getTime() ?? 0)
    let features = answer.features
    if (follows.value) {
      const before = features.map((feature) => {
        const { locationId } = feature.properties
        const decided = last?.decided.get(locationId)
        return decided && decided.answeredAt === times.get(locationId)
          ? decided.feature
          : feature
      })
      features = applyCrossingsToFeatures(
        features,
        store.crossings,
        clearsOthers.value,
        store.levelOrder,
        before,
        isNewer,
      )
    }
    let result = answer
    if (features !== answer.features) {
      const isUnchanged = previous?.geojson.features.every((feature, index) => {
        const { properties } = features[index]
        return (
          feature.properties.thresholdSeverity ===
            properties.thresholdSeverity &&
          feature.properties.thresholdIconName === properties.thresholdIconName
        )
      })
      result = isUnchanged ? previous!.geojson : { ...answer, features }
    }
    const decided = new Map(
      result.features.map((feature) => {
        const { locationId } = feature.properties
        return [locationId, { answeredAt: times.get(locationId), feature }]
      }),
    )
    last = { answer, geojson: result, decided }
    return result
  })

  const locations = computed(() =>
    convertGeoJsonToFewsPiLocation(geojson.value),
  )

  const thresholdFilter = computed<LocationThresholdFilter | undefined>(
    (previous) => {
      if (
        !followsLevels.value ||
        store.selectedWarningLevelIds.length === 0 ||
        store.request.status !== 'ready'
      ) {
        return undefined
      }
      const locationIds = locationsOfLevels(
        geojson.value.features,
        store.crossings,
        store.selectedWarningLevels,
      )
      const isUnchanged =
        previous?.locationIds.length === locationIds.length &&
        locationIds.every((id, index) => id === previous.locationIds[index])
      return isUnchanged ? previous : { locationIds }
    },
  )

  /** FEWS says how many locations cross a level, but not which */
  const isCountOnly = computed(
    () =>
      store.request.status === 'ready' &&
      store.kind === 'levels' &&
      store.locationCount === undefined,
  )
  const crossingsNow = () => {
    // Another count is another set of crossings
    if (isCountOnly.value) return `count ${store.thresholds?.locationCount}`
    if (store.locationCount === undefined) return undefined
    return crossingsSignature(store.crossings)
  }

  // Where the overview does not name each location like the map, or does not
  // name them at all, it cannot say that a crossing has ended, so the locations
  // are asked again when the crossings change. Also when they are not all there.
  const signature = computed(() =>
    follows.value && isLocationsComplete.value ? crossingsNow() : undefined,
  )
  /** The crossings the locations are known to go with */
  let seen: { nodeId: string; signature: string } | undefined
  /** The request under way */
  let asking: symbol | undefined

  async function ask(crossed?: typeof seen) {
    const own = Symbol()
    asking = own
    const isAnswered = await options.refreshLocations()
    // Of another node by now
    if (asking !== own) return
    asking = undefined
    // Without an answer it is asked again at the next refresh of the overview
    if (!isAnswered) return
    seen = crossed ?? seen
    compareCrossings()
  }

  /** Whether locations are older than one refresh of the overview */
  const isOutdated = () =>
    Date.now() - Math.min(...toValue(options.answeredAt).values()) >
    RESYNC_INTERVAL_MS

  function compareCrossings() {
    const value = signature.value
    if (value === undefined || asking) return
    const crossed = { nodeId: store.nodeId!, signature: value }
    // The first crossings of a node go with locations that are recent, or that
    // have each of them
    const isKnown =
      seen?.nodeId === crossed.nodeId
        ? isEachOnMap.value && !isCountOnly.value
        : isEachOnMap.value || !isOutdated()
    if (isKnown) seen = crossed
    else if (seen?.nodeId !== crossed.nodeId || seen.signature !== value) {
      void ask(crossed)
    }
  }

  watch(
    () => store.nodeId,
    () => (asking = undefined),
  )
  watch(signature, compareCrossings, { immediate: true })
  watch(
    () => (follows.value ? store.request.checkedAt : undefined),
    (checkedAt) => {
      if (!checkedAt || asking) return
      const hasFailed =
        toValue(options.hasFailed) && !toValue(options.isLoading)
      const value = crossingsNow()
      if (hasFailed) {
        void ask(
          value ? { nodeId: store.nodeId!, signature: value } : undefined,
        )
      } else compareCrossings()
    },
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
  watch(
    followsLevels,
    (isFollowing) => {
      if (isFollowing) store.addFilteredMap(map)
      else store.removeFilteredMap(map)
    },
    { immediate: true },
  )
  onScopeDispose(() => {
    store.removeFilteredMap(map)
    if (isReported) store.setLocationsOnMap(map, undefined)
  })

  /** The location of the row that was pressed in the overview */
  const shownLocation = computed(() =>
    follows.value ? store.shownOnMap : undefined,
  )

  function setDrawnLocations(locationIds: ReadonlySet<string> | undefined) {
    drawn.value = locationIds
  }

  return {
    geojson,
    locations,
    thresholdFilter,
    shownLocation,
    setDrawnLocations,
  }
}
