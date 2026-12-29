import type { TopologyNode } from '@deltares/fews-pi-requests'
import { computed, type ComputedRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, type RouteLocationNormalizedLoaded } from 'vue-router'

import {
  type ComponentType,
  componentTypeToRouteNameMap,
} from '@/lib/topology/component'
import { useViewName } from '@/services/useViewName'
import { useConfigStore } from '@/stores/config'
import { useLocationNamesStore } from '@/stores/locationNames'
import { useTopologyNodesStore } from '@/stores/topologyNodes'

/** The pages of a component without nodes, which can have a title of its own */
const viewOfComponent: Partial<Record<string, ComponentType>> = {
  HtmlDisplay: 'html-display',
  SchematicStatusDisplay: 'schematic-status-display',
  SpatialDisplay: 'map',
  SystemMonitor: 'system-monitor',
  TimeSeriesDisplay: 'charts',
}

const viewOfTopologyRoute = new Map<string, ComponentType>()
for (const [type, name] of Object.entries(componentTypeToRouteNameMap)) {
  // Two views can share a route: the tabs then show the first one as well
  if (!viewOfTopologyRoute.has(name)) {
    viewOfTopologyRoute.set(name, type as ComponentType)
  }
}

function lastOf(param: string | string[] | undefined): string | undefined {
  return (Array.isArray(param) ? param.at(-1) : param) || undefined
}

function viewOf(
  route: RouteLocationNormalizedLoaded,
): ComponentType | undefined {
  // The routes with a location are children of the route of the view
  for (const { name } of route.matched) {
    const type = viewOfTopologyRoute.get(String(name))
    if (type) return type
  }
  return viewOfComponent[String(route.matched[0]?.name)]
}

export interface PageName {
  /** Such as "Inland – Charts"; undefined until all its names are known */
  name: ComputedRef<string | undefined>
  /**
   * Changes with the node or the view, not with the location, the time or the
   * language. Undefined as long as there is no name.
   */
  key: ComputedRef<string | undefined>
}

/** What the page shows, in words: the title of the page without the app name */
export function usePageName(): PageName {
  const { t } = useI18n()
  const viewName = useViewName()
  const route = useRoute()
  const configStore = useConfigStore()
  const locationNamesStore = useLocationNamesStore()
  const topologyNodesStore = useTopologyNodesStore()

  const nodeCounts = computed(() => {
    const counts = new Map<string, number>()
    for (const { name } of topologyNodesStore._idToNodeMap.values()) {
      counts.set(name, (counts.get(name) ?? 0) + 1)
    }
    return counts
  })

  /** With the parent when another node has the same name */
  function nameOfNode({ id, name }: TopologyNode): string {
    if ((nodeCounts.value.get(name) ?? 0) < 2) return name
    const parentName = topologyNodesStore.getParentNodeById(id)?.name
    return parentName && parentName !== name ? `${name}, ${parentName}` : name
  }

  const locationName = computed(() => {
    const param = lastOf(route.params.locationIds ?? route.params.locationId)
    if (!param) return undefined
    const ids = param.split(',')
    const name = locationNamesStore.byId(ids[0])
    return name && ids.length > 1 ? `${name} +${ids.length - 1}` : name
  })

  const nodeId = computed(() => lastOf(route.params.nodeId))

  function nameOfNodePage(): string | undefined {
    const view = viewOf(route)
    const viewPart = view && viewName(view)
    if (!nodeId.value) return viewPart
    if (topologyNodesStore._idToNodeMap.size === 0) return undefined
    const node = topologyNodesStore.getNodeById(nodeId.value)
    const nodePart = node?.name && nameOfNode(node)
    return [nodePart, viewPart].filter(Boolean).join(' – ') || undefined
  }

  /** The name without the location */
  const baseName = computed(() => {
    const page = String(route.matched[0]?.name)
    switch (page) {
      case 'Login':
        return t('auth.signIn')
      case 'AuthLogout':
        return t('auth.signOut')
      case 'Default':
      case 'About':
        return t('layout.about')
      case 'TopologyDisplay':
      case 'TimeSeriesDisplay':
        return nameOfNodePage()
      default: {
        const view = viewOf(route)
        const title = configStore.getComponentByRoute(route)?.title
        return title || (view && viewName(view))
      }
    }
  })

  const name = computed(() =>
    baseName.value && locationName.value
      ? `${locationName.value}, ${baseName.value}`
      : baseName.value,
  )

  const key = computed(() => {
    const view = viewOf(route)
    // A node without its view is on the way to one
    if (!baseName.value || (nodeId.value && !view)) return undefined
    return JSON.stringify([
      route.matched[0]?.name,
      view,
      nodeId.value,
      route.params.path,
    ])
  })

  return { name, key }
}
