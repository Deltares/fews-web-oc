<template>
  <Teleport v-if="hasSideBar" defer to="#web-oc-sidebar-target">
    <TopologySidebar
      :nodeId="nodeId"
      :topologyId="topologyId"
      :topologyNode="topologyNode"
      :showActiveThresholdCrossingsForFilters="
        showActiveThresholdCrossingsForFilters
      "
      :thresholds="thresholds"
      :subNodes="subNodes"
      :showLeafNodesAsButton="showLeafsAsButton"
    />
  </Teleport>

  <template v-if="hasAppBar">
    <Teleport to="#app-bar-content-start">
      <DashboardBackLink :topologyId="topologyId" />
      <LeafNodeButtons
        v-if="nodesStore.nodeButtons.length > 0 && showLeafsAsButton"
        v-model:activeNodeId="nodesStore.activeNodeId"
        :items="nodesStore.nodeButtons"
      />
    </Teleport>

    <Teleport to="#app-bar-content-center">
      <DisplayTabs
        :nodeId="nodeId"
        :settings="componentSettings"
        :title="topologyNode?.name"
      />
    </Teleport>

    <Teleport to="#app-bar-content-end">
      <TopologySidePanel
        :topologyNode="topologyNode"
        :locationIds="locationIds"
        :showActiveThresholdCrossingsForFilters="
          showActiveThresholdCrossingsForFilters
        "
        :showComponent="componentSettings?.sidePanel?.showComponent"
        :componentSettingsReady="isComponentSettingsReady"
        :initialSidePanel="initialSidePanel"
        @navigate="onNavigate"
      />
    </Teleport>
  </template>

  <div class="tw:flex tw:w-full tw:h-full">
    <router-view v-slot="{ Component }">
      <component
        :is="Component"
        :topologyNode="topologyNode"
        :settings="componentSettings"
        @navigate="onNavigate"
      />
    </router-view>
  </div>
</template>

<script setup lang="ts">
import LeafNodeButtons from '@/components/general/LeafNodeButtons.vue'
import DisplayTabs from '@/components/DisplayTabs.vue'
import TopologySidebar from '@/components/topology/TopologySidebar.vue'
import TopologySidePanel from '@/components/topology/TopologySidePanel.vue'

import { useConfigStore } from '@/stores/config'

import type { WebOcTopologyDisplayConfig } from '@/lib/fews-config/types'

import { computed, onUnmounted, watch, watchEffect } from 'vue'
import {
  onBeforeRouteUpdate,
  RouteLocationNamedRaw,
  RouteLocationNormalized,
  useRoute,
  useRouter,
} from 'vue-router'
import { configManager } from '@/services/application-config'
import { displayTabsForNode } from '@/lib/topology/displayTabs.js'
import { useTopologyNodesStore } from '@/stores/topologyNodes'
import { useComponentSettings } from '@/services/useComponentSettings'
import { useAvailableWorkflowsStore } from '@/stores/availableWorkflows'
import type { NavigateRoute } from '@/lib/router'
import { fetchWmsCapabilitiesHeaders } from '@/lib/capabilities'
import { useNodesStore } from '@/stores/nodes'
import { nodeButtonItems } from '@/lib/topology/nodes'
import { useWarningLevelsStore } from '@/stores/warningLevels'
import { useSearchContext } from '@/stores/searchContext'
import DashboardBackLink from '@/components/dashboard/DashboardBackLink.vue'
import { withoutDashboardReturn } from '@/lib/dashboard/fullDisplay'
import { withoutReportQuery } from '@/lib/router/reportQuery'

interface Props {
  topologyId?: string
  nodeId?: string | string[]
  panelId?: string
  layerName?: string
  locationIds?: string
  latitude?: string
  longitude?: string
  productKey?: string
  hasAppBar?: boolean
  hasSideBar?: boolean
  embed?: string
}

const props = withDefaults(defineProps<Props>(), {
  hasAppBar: true,
  hasSideBar: true,
})

const route = useRoute()
const router = useRouter()

// Read before the side panel writes its own state to the address.
const initialSidePanel = route.query.sidePanel?.toString()

const baseUrl = configManager.get('VITE_FEWS_WEBSERVICES_URL')

const configStore = useConfigStore()
const availableWorkflowsStore = useAvailableWorkflowsStore()
const warningLevelsStore = useWarningLevelsStore()
const nodesStore = useNodesStore()
const topologyNodesStore = useTopologyNodesStore()
const searchContext = useSearchContext()

// Stop requesting thresholds for a node that is no longer shown
onUnmounted(() => {
  warningLevelsStore.setAllNodesRequested(false)
  warningLevelsStore.setTopologyNodeId(undefined)
  warningLevelsStore.selectedWarningLevelIds = []
})

try {
  await topologyNodesStore.fetch()
} catch (error) {
  console.error('Failed to fetch topology nodes', error)
}

// Clear the preferred workflow IDs when we unmount.
onUnmounted(() => availableWorkflowsStore.clearPreferredWorkflowIds())

const topologyNode = computed(() => {
  const nodeId = props.nodeId
  if (!nodeId) return

  const id = Array.isArray(nodeId) ? nodeId.at(-1) : nodeId
  if (id === undefined) return
  return topologyNodesStore.getNodeById(id)
})

// After the first await, like the watch below
warningLevelsStore.setAllNodesRequested(true)

const thresholds = computed(() => warningLevelsStore.allNodes.counts)

// Make sure the threshold levels are up to date for the current topology node.
// Without a node, or with one that is not in the topology, nothing of the node
// before it is kept. When the topology arrives later this runs again.
// Must stay after the first await: on a keyed remount the old view then
// unmounts, and clears the node, before this sets it again.
watch(
  () => topologyNode.value?.id,
  (newId) => {
    warningLevelsStore.setTopologyNodeId(newId)
    warningLevelsStore.selectedWarningLevelIds = []
  },
  { immediate: true },
)

const topologyComponentConfig = computed(() =>
  getComponentConfig(props.topologyId),
)

const topologyDisplayNodes = computed<string[] | undefined>(() => {
  return topologyComponentConfig.value?.topologyDisplayNodes
})

const showLeafsAsButton = computed(
  () => topologyComponentConfig.value?.showLeafNodesAsButtons ?? false,
)

const showActiveThresholdCrossingsForFilters = computed(
  () =>
    topologyComponentConfig.value?.showActiveThresholdCrossingsForFilters ??
    false,
)

// Pre-fetch WMS capabilities headers for better performance later on.
try {
  await fetchWmsCapabilitiesHeaders()
} catch (error) {
  console.error('Failed to pre-fetch WMS capabilities headers', error)
}

const subNodes = computed(() =>
  topologyNodesStore.getSubNodesForIds(topologyDisplayNodes.value),
)
watch(subNodes, (nodes) => warningLevelsStore.setMenuNodes(nodes), {
  immediate: true,
})

watch(
  [subNodes, () => props.topologyId],
  ([nodes, topologyId]) => searchContext.setTopologyNodes(nodes, topologyId),
  { immediate: true },
)
function getComponentConfig(topologyId?: string) {
  const component = topologyId
    ? configStore.getComponentById(topologyId)
    : undefined
  const config = component as WebOcTopologyDisplayConfig | undefined
  return config ?? configStore.getComponentByType('TopologyDisplay')
}

const { componentSettings, isReady: isComponentSettingsReady } =
  useComponentSettings(baseUrl, () => [
    topologyComponentConfig.value?.componentSettingsId,
    topologyNode.value?.componentSettingsId,
  ])

watchEffect(() => {
  if (showLeafsAsButton.value && Array.isArray(props.nodeId)) {
    const menuNodeId = props.nodeId[0]
    const menuNode = topologyNodesStore.getNodeById(menuNodeId)
    if (!menuNode) return
    nodesStore.setNodeButtons(
      nodeButtonItems(
        menuNode,
        props.topologyId,
        thresholds.value,
        showActiveThresholdCrossingsForFilters.value,
      ),
    )
    nodesStore.activeNodeId = props.nodeId[1]
  }
})

watch(
  () => topologyNodesStore.nodes,
  async () => {
    const to = await reroute(route)
    if (to) await router.replace(to)
  },
  { immediate: true },
)

function onNavigate(to: NavigateRoute) {
  const name = `Topology${String(to.name)}`
  const layerName = to.params?.layerName ?? props.layerName
  // The report selection belongs to the page it was made on
  const query = withoutReportQuery(route.query)

  switch (to.name) {
    case 'TimeSeriesDisplay':
      router.replace({
        name: 'TopologyTimeSeries',
        params: {
          ...to.params,
          topologyId: props.topologyId,
          nodeId: props.nodeId,
        },
        query,
        hash: route.hash,
      })
      break
    case 'SpatialDisplayWithLocation':
      router.push({
        name,
        params: {
          nodeId: props.nodeId,
          layerName,
          locationIds: to.params?.locationIds,
        },
        query,
      })
      break
    case 'SpatialDisplayWithCoordinates':
      router.push({
        name,
        params: {
          nodeId: props.nodeId,
          layerName,
          latitude: to.params?.latitude,
          longitude: to.params?.longitude,
        },
        query,
      })
      break
    case 'SpatialDisplay':
      router.push({
        name,
        params: {
          nodeId: props.nodeId,
          layerName,
        },
        query,
      })
      break
    case 'SSDTimeSeriesDisplay':
    case 'SchematicStatusDisplay':
      router.push({
        name,
        params: { ...to.params },
        query,
      })
      break
    case 'TopologyDisplay': {
      const rawNodeId = to.params?.nodeId
      const nodeId = (
        Array.isArray(rawNodeId) ? rawNodeId : [rawNodeId]
      ).filter((id): id is string => typeof id === 'string' && id.trim() !== '')

      if (nodeId.length === 0) {
        console.warn('Cannot navigate to topology node: invalid nodeId.', to)
        return
      }

      router.push({
        name: 'TopologyDisplay',
        params: {
          topologyId: route.params.topologyId,
          nodeId,
        },
        // Another node: without the way back to a dashboard, its time and
        // the report of the node that is left
        query: withoutReportQuery(withoutDashboardReturn(route.query)),
      })
      break
    }
    case 'MicroFrontendDisplay':
      router.push({
        name,
        params: {
          nodeId: props.nodeId,
        },
        query,
      })
      break
    case 'MicroFrontendTimeSeriesDisplay':
      router.push({
        name,
        params: {
          nodeId: props.nodeId,
          locationIds: to.params?.locationIds,
        },
        query,
      })
      break

    default:
      console.warn(`Unknown route name: ${String(to.name)}`)
  }
}

onBeforeRouteUpdate(reroute)

function getFirstSubNodeId() {
  const firstSubNode = subNodes.value[0]
  return firstSubNode
    ? topologyNodesStore.getFirstLeafNodeForId(firstSubNode.id)?.id
    : undefined
}

/** The address goes along: it has the chosen time and period */
async function reroute(
  to: RouteLocationNormalized,
  from?: RouteLocationNormalized,
) {
  const target = await defaultDisplayOf(to, from)
  return target && { ...target, query: to.query, hash: to.hash }
}

async function defaultDisplayOf(
  to: RouteLocationNormalized,
  from?: RouteLocationNormalized,
): Promise<RouteLocationNamedRaw | undefined> {
  if (
    !to.params.nodeId ||
    (Array.isArray(to.params.nodeId) && to.params.nodeId.length === 0)
  ) {
    const firstSubNodeId = getFirstSubNodeId()
    if (firstSubNodeId) {
      return defaultDisplayOf(
        { ...to, params: { ...to.params, nodeId: firstSubNodeId } },
        from,
      )
    }
    return
  }

  if (to.name !== 'TopologyDisplay') return

  const topologyId = to.params.topologyId as string | undefined
  const nodeId = Array.isArray(to.params.nodeId)
    ? to.params.nodeId[to.params.nodeId.length - 1]
    : to.params.nodeId
  const node = topologyNodesStore.getNodeById(nodeId)
  if (!node) return

  const parentNode = topologyNodesStore.getParentNodeById(nodeId)
  const parentNodeId = parentNode?.id

  const componentConfig = getComponentConfig(topologyId)

  const showLeafNodesAsButtons =
    componentConfig?.showLeafNodesAsButtons ?? false
  const hasOneNodeId =
    typeof to.params.nodeId === 'string' ||
    (Array.isArray(to.params.nodeId) && to.params.nodeId.length === 1)

  if (showLeafNodesAsButtons && hasOneNodeId) {
    if (node.topologyNodes === undefined && parentNodeId) {
      return {
        name: 'TopologyDisplay',
        params: {
          nodeId: [parentNodeId, nodeId],
          topologyId,
        },
      }
    } else {
      // A button of a node of this topology, not a link to elsewhere
      return nodesStore.getRouteTarget(
        nodeButtonItems(
          node,
          topologyId,
          thresholds.value,
          showActiveThresholdCrossingsForFilters.value,
        ),
      ) as RouteLocationNamedRaw | undefined
    }
  }

  const tabs = await displayTabsForNode(
    node,
    showLeafNodesAsButtons ? parentNodeId : undefined,
    topologyId,
    from,
  )
  const tab = tabs.find((t) => t.to.name === from?.name) ?? tabs[0]
  return tab?.to
}
</script>
