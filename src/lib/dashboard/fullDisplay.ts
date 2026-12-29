import type { TopologyNode } from '@deltares/fews-pi-requests'
import type {
  LocationQuery,
  LocationQueryRaw,
  RouteLocationNamedRaw,
} from 'vue-router'
import type { ComponentType } from '@/lib/topology/component'
import {
  nodeHasCharts,
  nodeHasDynamicReportDisplay,
  nodeHasMap,
  nodeHasReports,
  nodeHasSchematicStatusDisplay,
} from '@/lib/topology/nodes'

/**
 * A dashboard panel can be opened in the full display of its node, and the
 * full display leads back to the dashboard. Both ways are in the URL query:
 *
 * - `dashboard`: the node id path of the dashboard to go back to;
 * - `time`: the time a display starts at. Without it a display starts at the
 *   time the user chose before, or else follows the current time.
 */
export const DASHBOARD_QUERY = 'dashboard'
export const TIME_QUERY = 'time'

/** What a panel shows of its node, as far as a route can take it over */
export interface FullDisplayShown {
  plotId?: string
  layerName?: string
  locationIds?: string
  latitude?: string
  longitude?: string
  objectId?: string
}

const shownKeys = [
  'plotId',
  'layerName',
  'locationIds',
  'latitude',
  'longitude',
  'objectId',
] as const satisfies (keyof FullDisplayShown)[]

/** What a route can take over from the props of the display in a panel. */
export function shownFromProps(props: object | undefined): FullDisplayShown {
  const values: Record<string, unknown> = { ...props }
  const shown: FullDisplayShown = {}
  for (const key of shownKeys) {
    const value = values[key]
    if (typeof value === 'string' && value !== '') shown[key] = value
  }
  return shown
}

export interface FullDisplayPanel {
  component: ComponentType
  node: TopologyNode
  /** From `shownFromProps`, which leaves out what is empty */
  shown?: FullDisplayShown
  /**
   * What the user chose in the panel, in the URL query of the full display,
   * such as the analysis time of a report. Absent without a choice.
   */
  query?: Record<string, string>
}

/** A panel to open in its full display, at the time of the dashboard */
export interface FullDisplayRequest {
  panel: FullDisplayPanel
  /** See `timeToQuery` */
  time?: string
}

interface DisplayRoute {
  name: string
  params: Record<string, string | undefined>
}

interface FullDisplay {
  /** Whether the node has this display */
  has: (node: TopologyNode) => boolean
  /** The route of the display, with what it can take over from the panel */
  route: (shown: FullDisplayShown, node: TopologyNode) => DisplayRoute
}

function mapRoute({
  layerName,
  locationIds,
  latitude,
  longitude,
}: FullDisplayShown): DisplayRoute {
  if (locationIds) {
    return {
      name: 'TopologySpatialDisplayWithLocation',
      params: { layerName, locationIds },
    }
  }
  if (latitude && longitude) {
    return {
      name: 'TopologySpatialDisplayWithCoordinates',
      params: { layerName, latitude, longitude },
    }
  }
  return { name: 'TopologySpatialDisplay', params: { layerName } }
}

// The components with a full display of their own
const fullDisplays: Partial<Record<ComponentType, FullDisplay>> = {
  charts: {
    has: nodeHasCharts,
    route: ({ plotId }) => ({ name: 'TopologyTimeSeries', params: { plotId } }),
  },
  map: { has: nodeHasMap, route: mapRoute },
  report: {
    has: nodeHasReports,
    route: () => ({ name: 'TopologyReports', params: {} }),
  },
  'dynamic-report-display': {
    has: nodeHasDynamicReportDisplay,
    route: () => ({ name: 'TopologyDynamicReports', params: {} }),
  },
  'schematic-status-display': {
    has: nodeHasSchematicStatusDisplay,
    route: ({ objectId }, { scadaPanelId: panelId }) =>
      objectId
        ? {
            name: 'TopologySSDTimeSeriesDisplay',
            params: { panelId, objectId },
          }
        : { name: 'TopologySchematicStatusDisplay', params: { panelId } },
  },
}

/** Whether the node has a full display that matches the component. */
export function hasFullDisplay(
  component: ComponentType,
  node: TopologyNode | undefined,
): node is TopologyNode {
  if (!node) return false
  return fullDisplays[component]?.has(node) ?? false
}

export interface FullDisplayOptions {
  panel: FullDisplayPanel
  topologyId?: string
  /** Set where the leaves of the topology are shown as buttons */
  parentNodeId?: string
  /** The node id path of the dashboard the panel is in */
  dashboardNodeId: string[]
  /** The time of the dashboard, see `timeToQuery` */
  time?: string
}

/**
 * The route of the full display of a dashboard panel: the display that
 * matches the panel, not the default display of the node. Undefined when the
 * node has no such display.
 */
export function fullDisplayRoute(
  options: FullDisplayOptions,
): RouteLocationNamedRaw | undefined {
  const { panel } = options
  if (!hasFullDisplay(panel.component, panel.node)) return undefined
  const route = fullDisplays[panel.component]?.route(
    panel.shown ?? {},
    panel.node,
  )
  if (!route) return undefined

  const nodeId = options.parentNodeId
    ? [options.parentNodeId, panel.node.id]
    : [panel.node.id]
  const query: LocationQueryRaw = { ...panel.query }
  if (options.dashboardNodeId.length > 0) {
    query[DASHBOARD_QUERY] = options.dashboardNodeId
  }
  if (options.time) query[TIME_QUERY] = options.time
  return {
    name: route.name,
    params: { ...route.params, topologyId: options.topologyId, nodeId },
    query,
  }
}

function queryValues(value: LocationQuery[string] | undefined): string[] {
  const values = Array.isArray(value) ? value : [value]
  return values.filter((item): item is string => !!item)
}

/** The node id path of the dashboard a full display was opened from. */
export function dashboardFromQuery(query: LocationQuery): string[] {
  return queryValues(query[DASHBOARD_QUERY])
}

/** The time a display starts at; undefined when it follows the current time. */
export function timeFromQuery(query: LocationQuery): Date | undefined {
  const value = queryValues(query[TIME_QUERY])[0]
  if (!value) return undefined
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? undefined : date
}

/**
 * The time of a display for the URL. A display that follows the current time
 * has none, so the next display follows the current time as well.
 */
export function timeToQuery(
  date: Date | undefined,
  followNow: boolean,
): string | undefined {
  if (followNow || !date || Number.isNaN(date.getTime())) return undefined
  return date.toISOString()
}

function without(query: LocationQuery, names: string[]): LocationQuery {
  return Object.fromEntries(
    Object.entries(query).filter(([name]) => !names.includes(name)),
  )
}

/** The query without the time, and with the given time if there is one. */
export function withTime(
  query: LocationQuery,
  time: string | undefined,
): LocationQuery {
  const rest = without(query, [TIME_QUERY])
  return time ? { ...rest, [TIME_QUERY]: time } : rest
}

/** The query for a navigation that leaves the full display for another node. */
export function withoutDashboardReturn(query: LocationQuery): LocationQuery {
  return without(query, [DASHBOARD_QUERY, TIME_QUERY])
}

/** The route back to the dashboard a full display was opened from. */
export function dashboardReturnRoute(
  query: LocationQuery,
  topologyId: string | undefined,
  time: string | undefined,
): RouteLocationNamedRaw | undefined {
  const nodeId = dashboardFromQuery(query)
  if (nodeId.length === 0) return undefined
  return {
    name: 'TopologyDashboard',
    params: { topologyId, nodeId },
    query: time ? { [TIME_QUERY]: time } : {},
  }
}
