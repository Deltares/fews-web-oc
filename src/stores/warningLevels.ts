import { defineStore } from 'pinia'
import { ref, computed, reactive, shallowRef } from 'vue'
import type { TopologyNode } from '@deltares/fews-pi-requests'
import { useTopologyThresholds } from '@/services/useTopologyThresholds'
import { useTopologyNodesStore } from '@/stores/topologyNodes'
import { getResourcesIconsUrl } from '@/lib/fews-config'
import type { WarningLevel } from '@/lib/thresholds'
import { highestCrossings, nodeThresholdsKind } from '@/lib/thresholds/overview'
import { toNodeCrossingCounts, toNodeThresholds } from '@/lib/thresholds/model'

export const useWarningLevelsStore = defineStore('warningLevels', () => {
  const topologyNodesStore = useTopologyNodesStore()

  const nodeId = ref<string>()
  const selectedWarningLevelIds = ref<string[]>([])
  const allNodesRequested = ref(false)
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
    return nodeThresholdsKind(thresholds.value, !!node?.filterIds?.length)
  })

  const crossings = computed(() =>
    [...(thresholds.value?.crossings ?? [])].sort(
      (a, b) => b.severity - a.severity,
    ),
  )

  /** Undefined when FEWS did not say how many locations cross a level */
  const locationCount = computed(() => {
    if (nodeRequest.status.value !== 'ready') return undefined
    if (kind.value === 'noLevels') return undefined
    const count = highestCrossings(crossings.value).length
    // A count without the crossings is not shown as none
    if (!count && (thresholds.value?.locationCount ?? 0) !== 0) {
      return undefined
    }
    return count
  })

  const highestCrossing = computed(() =>
    highestCrossings(crossings.value).reduce<
      (typeof crossings.value)[number] | undefined
    >(
      (highest, crossing) =>
        !highest || crossing.severity > highest.severity ? crossing : highest,
      undefined,
    ),
  )

  const warningLevels = computed<WarningLevel[]>(() => {
    const highest = highestCrossings(crossings.value)
    const countFor = (id: string) =>
      highest.filter((crossing) => crossing.levelId === id).length

    const levels: WarningLevel[] = (thresholds.value?.levels ?? []).map(
      (level) => {
        // For warning levels with severity 0 we have no crossings
        const aggregated = level.aggregatedCount
        const locationCount =
          level.severity > 0
            ? countFor(level.id)
            : aggregated !== undefined && aggregated >= 0
              ? aggregated
              : undefined
        return { ...level, locationCount }
      },
    )

    // Levels that are crossed but not listed, so the levels add up to the total
    for (const crossing of highest) {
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
    retry: nodeRequest.retry,
  })

  const allNodes = reactive({
    counts: computed(() =>
      toNodeCrossingCounts(allNodesRequest.thresholds.value),
    ),
    status: allNodesRequest.status,
    stale: allNodesRequest.stale,
    checkedAt: allNodesRequest.checkedAt,
    retry: allNodesRequest.retry,
  })

  function setTopologyNodeId(id: string | undefined) {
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
    setTopologyNodeId,
    setAllNodesRequested,
    setMenuNodes,
  }
})
