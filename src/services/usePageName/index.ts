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
import { useSsdPanelTitlesStore } from '@/stores/ssdPanelTitles'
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
  const ssdPanelTitlesStore = useSsdPanelTitlesStore()
  const topologyNodesStore = useTopologyNodesStore()

  /** The names of the nodes above a node, the nearest first */
  function ancestorNames({ id }: TopologyNode): string[] {
    // A set, as an id that is used twice can make a circle
    const ancestors = new Set<TopologyNode>()
    let parent = topologyNodesStore.getParentNodeById(id)
    while (parent && !ancestors.has(parent)) {
      ancestors.add(parent)
      parent = topologyNodesStore.getParentNodeById(parent.id)
    }
    return Array.from(ancestors, ({ name }) => name)
  }

  /**
   * With the ancestors that tell it apart from other nodes with the same name:
   * "Gauges, North" when both North and South have Rivers with Gauges.
   */
  function nameOfNode(node: TopologyNode): string {
    let others = [...topologyNodesStore._idToNodeMap.values()]
      .filter(({ id, name }) => name === node.name && id !== node.id)
      .map(ancestorNames)
    const names = [node.name]
    for (const ancestor of ancestorNames(node)) {
      const left = others.filter((ancestors) => ancestors.includes(ancestor))
      if (left.length === others.length || ancestor === node.name) continue
      names.push(ancestor)
      others = left
    }
    return names.join(', ')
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

  /** Of a page with only schematic status displays, not of one of a node */
  const isSsdPage = computed(
    () => route.matched[0]?.name === 'SchematicStatusDisplay',
  )
  const ssdPanelTitle = computed(() => {
    const panelId = isSsdPage.value && lastOf(route.params.panelId)
    return panelId ? ssdPanelTitlesStore.byId(panelId) : undefined
  })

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
        const viewPart = title || (view && viewName(view))
        return (
          [ssdPanelTitle.value, viewPart].filter(Boolean).join(' – ') ||
          undefined
        )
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
    // The panels are still loading, or the first one will be opened
    if (isSsdPage.value && ssdPanelTitle.value === undefined) return undefined
    return JSON.stringify([
      route.matched[0]?.name,
      view,
      nodeId.value,
      route.params.path,
      isSsdPage.value && route.params.panelId,
    ])
  })

  return { name, key }
}
