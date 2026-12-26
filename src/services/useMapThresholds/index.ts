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
import { useWarningLevelsStore } from '@/stores/warningLevels'

interface Options {
  /** The answer of the locations request */
  geojson: MaybeRefOrGetter<FeatureCollection<Geometry, Location>>
  isLoading: MaybeRefOrGetter<boolean>
  /** A request of the present locations failed */
  hasFailed: MaybeRefOrGetter<boolean>
  /** When the present locations were last answered */
  answeredAt: MaybeRefOrGetter<Date | undefined>
  /** The node of the map; none for a map that follows no overview */
  nodeId: MaybeRefOrGetter<string | undefined>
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
        isStale: store.request.stale,
        locationsAnsweredAt: toValue(options.answeredAt)?.getTime(),
        overviewAnsweredAt: store.request.checkedAt?.getTime(),
      }),
  )

  // What was last decided, for as long as there is no newer locations answer
  let last:
    | {
        answer: FeatureCollection<Geometry, Location>
        answeredAt: Date | undefined
        geojson: FeatureCollection<Geometry, Location>
      }
    | undefined
  // The same object for as long as nothing differs: the map gets its source
  // again for each new one
  const geojson = computed<FeatureCollection<Geometry, Location>>(() => {
    const answer = toValue(options.geojson)
    const answeredAt = toValue(options.answeredAt)
    const previous = last?.answer === answer ? last : undefined
    const features = follows.value
      ? applyCrossingsToFeatures(
          answer.features,
          store.crossings,
          clearsOthers.value,
          store.levelOrder,
          previous?.answeredAt === answeredAt
            ? previous?.geojson.features
            : undefined,
        )
      : answer.features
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
    last = { answer, answeredAt, geojson: result }
    return result
  })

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

  // Where the overview does not name each location like the map, it cannot say
  // that a crossing has ended, so the locations are asked again when the
  // crossings change. Also when they are not all there.
  const signature = computed(() =>
    follows.value &&
    store.locationCount !== undefined &&
    isLocationsComplete.value
      ? crossingsSignature(store.crossings)
      : undefined,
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

  function compareCrossings() {
    const value = signature.value
    if (value === undefined || asking) return
    const crossed = { nodeId: store.nodeId!, signature: value }
    if (seen?.nodeId !== crossed.nodeId || isEachOnMap.value) seen = crossed
    else if (seen.signature !== value) void ask(crossed)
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
      if (hasFailed) void ask()
      else compareCrossings()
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
  onScopeDispose(() => {
    if (isReported) store.setLocationsOnMap(map, undefined)
  })

  function setDrawnLocations(locationIds: ReadonlySet<string> | undefined) {
    drawn.value = locationIds
  }

  return { geojson, locations, thresholdFilter, setDrawnLocations }
}
