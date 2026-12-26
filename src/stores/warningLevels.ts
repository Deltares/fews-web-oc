import { defineStore } from 'pinia'
import {
  ref,
  computed,
  reactive,
  shallowReactive,
  shallowRef,
  watch,
} from 'vue'
import { useStorage } from '@vueuse/core'
import type { TopologyNode } from '@deltares/fews-pi-requests'
import { useTopologyThresholds } from '@/services/useTopologyThresholds'
import { useTopologyNodesStore } from '@/stores/topologyNodes'
import { getResourcesIconsUrl } from '@/lib/fews-config'
import type { WarningLevel } from '@/lib/thresholds'
import {
  compareLevels,
  highestCrossings,
  nodeThresholdsKind,
} from '@/lib/thresholds/overview'
import { toNodeCrossingCounts, toNodeThresholds } from '@/lib/thresholds/model'

export const useWarningLevelsStore = defineStore('warningLevels', () => {
  const topologyNodesStore = useTopologyNodesStore()

  const nodeId = ref<string>()
  const selectedWarningLevelIds = ref<string[]>([])
  const allNodesRequested = ref(false)
  /** What the user chose to see, if anything */
  const scopeChoice = ref<'node' | 'all'>()
  /**
   * Whether the map leaves out the locations of other levels instead of dimming
   * them, for the rest of the session
   */
  const hideOthers = useStorage(
    'weboc-map-hide-others-v1.0.0',
    false,
    sessionStorage,
    { writeDefaults: false },
  )
  /** The location whose row was last pressed, for the map to show */
  const shownOnMap = shallowRef<{ locationId: string }>()
  /** The nodes at the top of the menu */
  const menuNodes = shallowRef<TopologyNode[]>([])

  const nodeRequest = useTopologyThresholds(() =>
    nodeId.value !== undefined ? { nodeId: nodeId.value } : undefined,
  )
  const allNodesRequest = useTopologyThresholds(() =>
    allNodesRequested.value ? {} : undefined,
  )

  // By id: for a node FEWS does not know it answers with other nodes
  const thresholds = computed(() => {
    const node = nodeRequest.thresholds.value.find(
      (node) => node.id === nodeId.value,
    )
    return node && toNodeThresholds(node, getResourcesIconsUrl)
  })

  const kind = computed(() => {
    const node =
      nodeId.value === undefined
        ? undefined
        : topologyNodesStore.getNodeById(nodeId.value)
    return nodeThresholdsKind(
      thresholds.value,
      !!node?.filterIds?.length,
      nodeRequest.thresholds.value.length > 0,
    )
  })

  /** The level ids in the order of FEWS, to order levels of equal severity */
  const levelOrder = computed(
    () => thresholds.value?.levels.map((level) => level.id) ?? [],
  )

  const crossings = computed(() =>
    [...(thresholds.value?.crossings ?? [])].sort(
      compareLevels(levelOrder.value),
    ),
  )

  const highest = computed(() =>
    highestCrossings(crossings.value, levelOrder.value),
  )

  /** Undefined when FEWS did not say how many locations cross a level */
  const locationCount = computed(() => {
    if (nodeRequest.status.value !== 'ready') return undefined
    if (kind.value === 'noLevels' || kind.value === 'unknown') return undefined
    const count = highest.value.length
    // A count without the crossings is not shown as none
    if (!count && (thresholds.value?.locationCount ?? 0) !== 0) {
      return undefined
    }
    return count
  })

  const highestCrossing = computed(() =>
    crossings.value.find((crossing) => crossing.severity > 0),
  )

  const warningLevels = computed<WarningLevel[]>(() => {
    const countFor = (id: string) =>
      highest.value.filter((crossing) => crossing.levelId === id).length

    const levels: WarningLevel[] = (thresholds.value?.levels ?? []).map(
      (level) => {
        // For warning levels with severity 0 we have no crossings
        if (level.severity > 0) {
          return { ...level, locationCount: countFor(level.id) }
        }
        const aggregated = level.aggregatedCount ?? -1
        return {
          ...level,
          locationCount: aggregated >= 0 ? aggregated : undefined,
        }
      },
    )

    // Levels that are crossed but not listed, so the levels add up to the total
    for (const crossing of highest.value) {
      const id = crossing.levelId
      if (levels.some((level) => level.id === id)) continue
      levels.push({
        id,
        name: crossing.levelName ?? '',
        severity: crossing.severity,
        icon: crossing.icon || undefined,
        locationCount: countFor(id),
      })
    }

    return levels.sort((a, b) => b.severity - a.severity)
  })

  /**
   * All crossings of the locations that cross one of the selected levels, also
   * when that is not the highest level of the location.
   */
  const selectedCrossings = computed(() => {
    if (selectedWarningLevelIds.value.length === 0) return crossings.value

    const locationIds = new Set(
      crossings.value
        .filter((crossing) =>
          selectedWarningLevelIds.value.includes(crossing.levelId),
        )
        .map((crossing) => crossing.locationId),
    )
    return crossings.value.filter((crossing) =>
      locationIds.has(crossing.locationId),
    )
  })

  // A filter on a level without a button could not be taken off again
  watch(warningLevels, (levels) => {
    if (nodeRequest.status.value !== 'ready') return
    const ids = new Set(levels.map((level) => level.id))
    const kept = selectedWarningLevelIds.value.filter((id) => ids.has(id))
    if (kept.length < selectedWarningLevelIds.value.length) {
      selectedWarningLevelIds.value = kept
    }
  })

  const selectedWarningLevels = computed(() => {
    if (selectedWarningLevelIds.value.length === 0) return warningLevels.value

    return warningLevels.value.filter((level) =>
      selectedWarningLevelIds.value.includes(level.id),
    )
  })

  const request = reactive({
    status: nodeRequest.status,
    stale: nodeRequest.stale,
    checkedAt: nodeRequest.checkedAt,
    retrying: nodeRequest.retrying,
    retry: nodeRequest.retry,
  })

  const allNodes = reactive({
    counts: computed(() =>
      toNodeCrossingCounts(allNodesRequest.thresholds.value),
    ),
    status: allNodesRequest.status,
    stale: allNodesRequest.stale,
    checkedAt: allNodesRequest.checkedAt,
    retrying: allNodesRequest.retrying,
    retry: allNodesRequest.retry,
  })

  const drawnByMap = shallowReactive(new Map<symbol, ReadonlySet<string>>())

  /** The locations drawn on the maps of the node; undefined without a map */
  const locationsOnMap = computed<ReadonlySet<string> | undefined>(() => {
    const maps = [...drawnByMap.values()]
    if (maps.length < 2) return maps[0]
    return new Set(maps.flatMap((locationIds) => [...locationIds]))
  })

  function setLocationsOnMap(
    map: symbol,
    locationIds: ReadonlySet<string> | undefined,
  ) {
    if (locationIds) drawnByMap.set(map, locationIds)
    else drawnByMap.delete(map)
  }

  const filteredMaps = shallowReactive(new Set<symbol>())

  /** A map follows the selected levels; a dashboard has maps that do not */
  const isMapFiltered = computed(
    () => filteredMaps.size > 0 && selectedWarningLevelIds.value.length > 0,
  )

  function setMapFollowsLevels(map: symbol, follows: boolean) {
    if (follows) filteredMaps.add(map)
    else filteredMaps.delete(map)
  }

  function showOnMap(locationId: string | undefined) {
    shownOnMap.value = locationId === undefined ? undefined : { locationId }
  }

  function clearLevels() {
    selectedWarningLevelIds.value = []
  }

  function setTopologyNodeId(id: string | undefined) {
    if (id !== nodeId.value) shownOnMap.value = undefined
    nodeId.value = id
  }

  function setAllNodesRequested(requested: boolean) {
    allNodesRequested.value = requested
  }

  function setMenuNodes(nodes: TopologyNode[]) {
    menuNodes.value = nodes
  }

  return {
    nodeId,
    selectedWarningLevelIds,
    selectedWarningLevels,
    scopeChoice,
    levelOrder,
    warningLevels,
    thresholds,
    kind,
    crossings,
    selectedCrossings,
    locationCount,
    highestCrossing,
    request,
    allNodes,
    menuNodes,
    locationsOnMap,
    setLocationsOnMap,
    hideOthers,
    isMapFiltered,
    setMapFollowsLevels,
    clearLevels,
    shownOnMap,
    showOnMap,
    setTopologyNodeId,
    setAllNodesRequested,
    setMenuNodes,
  }
})
