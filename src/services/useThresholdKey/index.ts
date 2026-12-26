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
import { getResourcesIconsUrl } from '@/lib/fews-config'
import { toNodeThresholds } from '@/lib/thresholds/model'
import { toWarningLevels } from '@/lib/thresholds/overview'
import {
  getKeyLevels,
  type KeySource,
  type ThresholdKey,
} from '@/lib/thresholds/thresholdKey'
import { useNodeThresholdsStore } from '@/stores/nodeThresholds'
import { useWarningLevelsStore } from '@/stores/warningLevels'

interface Options {
  /** The locations as the map has them */
  geojson: MaybeRefOrGetter<FeatureCollection<Geometry, Location>>
  /** The node of the map, also of one that does not follow the overview */
  nodeId: MaybeRefOrGetter<string | undefined>
  /** Whether the map follows the level filter of the overview */
  followsLevels: boolean
}

/**
 * The levels that explain the threshold icons of a map: those of its own node,
 * so not always those of the overview. Then they are asked for here, but only
 * when the map has a crossing to explain.
 */
export function useThresholdKey(options: Options) {
  const store = useWarningLevelsStore()
  const nodeThresholds = useNodeThresholdsStore()
  let acquiredId: string | undefined
  const nodeId = computed(() => toValue(options.nodeId))
  const isOfOverview = computed(
    () => nodeId.value !== undefined && nodeId.value === store.nodeId,
  )
  const hasCrossing = computed(() =>
    toValue(options.geojson).features.some(
      ({ properties }) => (properties.thresholdSeverity ?? 0) > 0,
    ),
  )

  // Not for a map that follows the overview: that is there for the same node,
  // or will be as soon as both have gone to the next one
  const askedId = computed(() =>
    !options.followsLevels && !isOfOverview.value && hasCrossing.value
      ? nodeId.value
      : undefined,
  )
  const own = shallowRef<ReturnType<typeof nodeThresholds.acquire>>()
  // After the update: the page changes its node before that of its maps, and
  // these may be gone by then
  watch(
    askedId,
    (id, previousId) => {
      own.value = id === undefined ? undefined : nodeThresholds.acquire(id)
      if (previousId !== undefined) nodeThresholds.release(previousId)
      acquiredId = id
    },
    { flush: 'post', immediate: true },
  )
  onScopeDispose(() => {
    if (acquiredId !== undefined) nodeThresholds.release(acquiredId)
  })

  const isLoading = computed(() => {
    if (!hasCrossing.value) return false
    if (isOfOverview.value) return store.request.status === 'loading'
    if (askedId.value === undefined) return false
    return !own.value || own.value.status.value === 'loading'
  })

  const source = computed<KeySource | undefined>(() => {
    if (isOfOverview.value) {
      if (store.request.status !== 'ready') return undefined
      return {
        levels: store.warningLevels,
        crossings: store.crossings,
        levelOrder: store.levelOrder,
        hasCounts: store.locationCount !== undefined,
      }
    }
    // By id: for a node FEWS does not know it answers with other nodes
    const node = own.value?.thresholds.value.find(
      ({ id }) => id === nodeId.value,
    )
    if (!node) return undefined
    const thresholds = toNodeThresholds(node, getResourcesIconsUrl)
    return {
      levels: toWarningLevels(thresholds),
      crossings: thresholds.crossings,
      levelOrder: thresholds.levels.map(({ id }) => id),
      // Not when FEWS only counts them
      hasCounts: thresholds.crossings.length > 0 || !thresholds.locationCount,
    }
  })

  const staleSince = computed(() => {
    if (isOfOverview.value) {
      return store.request.stale ? store.request.checkedAt : undefined
    }
    return own.value?.stale.value ? own.value.checkedAt.value : undefined
  })

  return computed<ThresholdKey>(() => ({
    levels: getKeyLevels(
      toValue(options.geojson).features,
      source.value,
      getResourcesIconsUrl,
    ),
    canSelect:
      options.followsLevels && isOfOverview.value && source.value !== undefined,
    isLoading: isLoading.value,
    crossings: source.value?.crossings ?? [],
    levelOrder: source.value?.levelOrder ?? [],
    staleSince: staleSince.value,
  }))
}
