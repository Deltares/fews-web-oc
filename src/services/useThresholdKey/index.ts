import type { Location } from '@deltares/fews-pi-requests'
import type { FeatureCollection, Geometry } from 'geojson'
import { computed, toValue, type MaybeRefOrGetter } from 'vue'
import { getResourcesIconsUrl } from '@/lib/fews-config'
import { toNodeThresholds } from '@/lib/thresholds/model'
import { toWarningLevels } from '@/lib/thresholds/overview'
import {
  getKeyLevels,
  type KeySource,
  type ThresholdKey,
} from '@/lib/thresholds/thresholdKey'
import { useTopologyThresholds } from '@/services/useTopologyThresholds'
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
  const nodeId = computed(() => toValue(options.nodeId))
  const isOfOverview = computed(
    () => nodeId.value !== undefined && nodeId.value === store.nodeId,
  )
  const hasCrossing = computed(() =>
    toValue(options.geojson).features.some(
      ({ properties }) => (properties.thresholdSeverity ?? 0) > 0,
    ),
  )

  const own = useTopologyThresholds(() =>
    nodeId.value !== undefined && !isOfOverview.value && hasCrossing.value
      ? { nodeId: nodeId.value }
      : undefined,
  )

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
    const node = own.thresholds.value.find(({ id }) => id === nodeId.value)
    if (!node) return undefined
    const thresholds = toNodeThresholds(node, getResourcesIconsUrl)
    return {
      levels: toWarningLevels(thresholds),
      crossings: thresholds.crossings,
      levelOrder: thresholds.levels.map(({ id }) => id),
      hasCounts: thresholds.crossings.length > 0,
    }
  })

  return computed<ThresholdKey>(() => ({
    levels: getKeyLevels(
      toValue(options.geojson).features,
      source.value,
      getResourcesIconsUrl,
    ),
    canSelect:
      options.followsLevels && isOfOverview.value && source.value !== undefined,
  }))
}
