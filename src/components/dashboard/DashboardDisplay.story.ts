import 'maplibre-gl/dist/maplibre-gl.css'
import '@/assets/maplibre-override.css'
import {
  computed,
  defineAsyncComponent,
  defineComponent,
  h,
  ref,
  Suspense,
} from 'vue'
import { Map as MapLibreMap } from 'maplibre-gl'
import { RouterView, type RouteRecordRaw, useRouter } from 'vue-router'
import { defineCustomElements } from '@deltares/fews-ssd-webcomponent/loader'
import {
  provideHostRefreshContext,
  provideHostWebserviceContext,
} from '@deltares/fews-web-oc-composables'
import type { TopologyNode, WebOCDashboard } from '@deltares/fews-pi-requests'
import { frame, frameProps, type FrameProps } from '@/components/ui/storyFrame'
import { configManager } from '@/services/application-config'
import { useTopologyNodesStore } from '@/stores/topologyNodes'
import { useUserSettingsStore } from '@/stores/userSettings'

import { useTimeOfAddress } from '@/services/useDisplayTime'
import { useOpenFullDisplay } from '@/services/useFullDisplay'
import DashboardBackLink from './DashboardBackLink.vue'

const DashboardDisplay = defineAsyncComponent(
  () => import('./DashboardDisplay.vue'),
)
const DynamicReportDisplayView = defineAsyncComponent(
  () => import('@/views/DynamicReportDisplayView.vue'),
)
const SchematicStatusDisplay = defineAsyncComponent(
  () => import('@/components/ssd/SchematicStatusDisplay.vue'),
)
const SpatialDisplay = defineAsyncComponent(
  () => import('@/components/spatialdisplay/SpatialDisplay.vue'),
)

const nodes = [
  {
    id: 'river-overview',
    name: 'River overview',
    displayId: 'story-display',
    dynamicReportDisplay: { id: 'overview-report' },
  },
  {
    id: 'bulletin',
    name: 'Bulletin',
    reportDisplay: { reports: [{ moduleInstanceId: 'Bulletin' }] },
  },
  {
    id: 'bulletin-south',
    name: 'Bulletin',
    reportDisplay: { reports: [{ moduleInstanceId: 'Bulletin' }] },
  },
  {
    id: 'coast',
    name: 'Coast',
    gridDisplaySelection: { plotId: 'currents' },
  },
  {
    id: 'webcam',
    name: 'Webcam at the weir',
    embedUrl: 'about:blank',
  },
  { id: 'sea', name: 'Open sea', gridDisplaySelection: { plotId: 'waves' } },
  { id: 'pumps', name: 'Pumping station', scadaPanelId: 'pumps' },
  { id: 'feeds', name: 'Data feeds' },
  {
    id: 'story-dashboard-node',
    name: 'Story dashboard',
    dashboardPanels: [{ id: 'story-dashboard' }],
  },
  // A second node for each display with a time slider of its own
  {
    id: 'river-south',
    name: 'Southern rivers',
    dynamicReportDisplay: { id: 'overview-report' },
  },
  { id: 'pumps-south', name: 'Southern pumps', scadaPanelId: 'pumps' },
] as TopologyNode[]

/**
 * Four panels: a chart and a report of the same node, another report, and a
 * panel without a toolbar. The web service is mocked by the tests, see
 * tests/components/DashboardPanels.spec.ts.
 */
const dashboard = {
  id: 'story-dashboard',
  name: 'Story dashboard',
  cssTemplate: 'css/story-dashboard.css',
  groups: [
    {
      elements: [
        {
          gridTemplateArea: 'a',
          items: [
            {
              component: 'charts',
              topologyNodeId: 'river-overview',
              componentSettingsId: 'story-settings',
            },
          ],
        },
        {
          gridTemplateArea: 'b',
          items: [
            {
              component: 'dynamic-report-display',
              topologyNodeId: 'river-overview',
              componentSettingsId: 'story-settings',
            },
          ],
        },
      ],
    },
    {
      elements: [
        {
          gridTemplateArea: 'c',
          items: [
            {
              component: 'report',
              topologyNodeId: 'bulletin',
              componentSettingsId: 'story-settings',
            },
          ],
        },
        {
          gridTemplateArea: 'd',
          items: [{ component: 'embed-url', topologyNodeId: 'webcam' }],
        },
      ],
    },
  ],
} as unknown as WebOCDashboard

/** For tests: what the map draws cannot be read from the page */
const { addLayer } = MapLibreMap.prototype
MapLibreMap.prototype.addLayer = function (...args) {
  Object.assign(globalThis, { storyMap: this })
  return addLayer.apply(this, args)
}

const panelsProps = {
  ...frameProps,
  width: { type: Number, default: 1100 },
  height: { type: Number, default: 560 },
  /** Another dashboard with the same panels, to test a change of dashboard */
  dashboardId: { type: String, default: 'story-dashboard' },
  /** The name of the node of the chart and the dynamic report */
  overviewNodeName: { type: String, default: 'River overview' },
  /** The name of the node of the report panel */
  reportNodeName: { type: String, default: 'Bulletin' },
  /** A map in place of the panel without a toolbar */
  map: { type: Boolean, default: false },
  /** The name of the node of the map; its layer is called Currents */
  mapNodeName: { type: String, default: 'Coast' },
  /**
   * A second report in place of the panel without a toolbar: of another
   * node with the same name, under another parent
   */
  twinReports: { type: Boolean, default: false },
  /**
   * Two maps with other time steps: Currents, every hour, and Waves, every
   * six hours, in place of the report and the panel without a toolbar
   */
  twoMaps: { type: Boolean, default: false },
  /**
   * A schematic in place of the chart, and the panel of the dynamic report
   * shows an embedded page instead after the action "swap" of the schematic
   */
  swap: { type: Boolean, default: false },
  /**
   * With `map`: a schematic in place of the report, in the same group as
   * the map, whose dashboard action opens a location of the map
   */
  mapLocation: { type: Boolean, default: false },
  /** The map has locations: the web service says which thresholds they cross */
  locations: { type: Boolean, default: false },
  /** A schematic in place of the panel without a toolbar */
  schematic: { type: Boolean, default: false },
  /** The system monitor in place of the panel without a toolbar */
  systemMonitor: { type: Boolean, default: false },
  /** Whether the node of the chart panel has a display with charts */
  chartsDisplay: { type: Boolean, default: true },
  layout: { type: String, default: 'framed' },
}

interface PanelsProps extends FrameProps {
  width: number
  height: number
  dashboardId: string
  overviewNodeName: string
  reportNodeName: string
  twinReports: boolean
  map: boolean
  swap: boolean
  mapLocation: boolean
  locations: boolean
  twoMaps: boolean
  schematic: boolean
  systemMonitor: boolean
  mapNodeName: string
  chartsDisplay: boolean
  layout: string
}

/** The web service, the nodes and the dashboard of the stories */
function usePanelsStory(props: PanelsProps) {
  configManager.update({
    VITE_FEWS_WEBSERVICES_URL: `${window.location.origin}/test-fews`,
  })
  provideHostWebserviceContext({
    getBaseUrl: () => configManager.get('VITE_FEWS_WEBSERVICES_URL'),
    getAuthorizationHeaders: () => Promise.resolve(new Headers()),
  })
  provideHostRefreshContext({ systemTick: ref<Date>() })
  const store = useTopologyNodesStore()
  const names: Record<string, string> = {
    'river-overview': props.overviewNodeName,
    bulletin: props.reportNodeName,
    coast: props.mapNodeName,
  }
  const storyNodes = nodes.map((node) => ({
    ...node,
    name: names[node.id] ?? node.name,
    displayId: props.chartsDisplay ? node.displayId : undefined,
    ...(props.locations && node.id === 'coast' && { filterIds: ['gauges'] }),
  }))
  // Two groups, so that nodes with the same name differ in their parent
  const groups = [
    { id: 'north', name: 'North', topologyNodes: storyNodes.slice(0, 2) },
    { id: 'south', name: 'South', topologyNodes: storyNodes.slice(2) },
  ]
  store.nodes = groups
  for (const group of groups) {
    for (const node of group.topologyNodes) {
      store._idToNodeMap.set(node.id, node)
      store._childIdToParentNodeMap.set(node.id, group)
    }
  }

  const layoutSetting = useUserSettingsStore().get('ui.layout')
  if (layoutSetting?.type === 'oneOfMultiple') {
    useUserSettingsStore().add({ ...layoutSetting, value: props.layout })
  }

  const shownDashboard = computed(() => {
    const groups = structuredClone(dashboard.groups ?? [])
    const last = groups.at(-1)?.elements?.at(-1)
    if (props.map && last) {
      last.items = [{ component: 'map', topologyNodeId: 'coast' }]
    }
    const report = groups.at(-1)?.elements?.at(0)
    if (props.twoMaps && last && report) {
      last.items = [{ component: 'map', topologyNodeId: 'coast' }]
      report.items = [{ component: 'map', topologyNodeId: 'sea' }]
    }
    // An action reaches the panels of its own group: the schematic takes the
    // place of the chart, next to the dynamic report
    const [chart, dynamicReport] = groups.at(0)?.elements ?? []
    if (props.swap && chart && dynamicReport?.items) {
      chart.items = [
        { component: 'schematic-status-display', topologyNodeId: 'pumps' },
      ]
      dynamicReport.items = [
        { ...dynamicReport.items[0], actionIds: ['report'] },
        {
          component: 'embed-url',
          topologyNodeId: 'webcam',
          actionIds: ['swap'],
        },
      ]
    }
    const beforeLast = groups.at(-1)?.elements?.at(-2)
    if (props.mapLocation && beforeLast) {
      beforeLast.items = [
        { component: 'schematic-status-display', topologyNodeId: 'pumps' },
      ]
    }
    if (props.schematic && last) {
      last.items = [
        { component: 'schematic-status-display', topologyNodeId: 'pumps' },
      ]
    }
    if (props.systemMonitor && last) {
      last.items = [{ component: 'system-monitor', topologyNodeId: 'feeds' }]
    }
    if (props.twinReports && last) {
      last.items = [
        {
          component: 'report',
          topologyNodeId: 'bulletin-south',
          componentSettingsId: 'story-settings',
        },
      ]
    }
    return { ...dashboard, groups, id: props.dashboardId }
  })

  // The map has its toolbar in the framed layout of the WebOC
  const layoutAttributes = () => ({
    class: 'weboc-layout',
    'data-layout': props.layout,
    style: { height: `${props.height}px`, width: `${props.width}px` },
  })
  return { shownDashboard, layoutAttributes }
}

/** A dashboard with its panels; `width` is the width of the dashboard in px */
export const Panels = defineComponent({
  props: panelsProps,
  setup(props) {
    const { shownDashboard, layoutAttributes } = usePanelsStory(
      props as PanelsProps,
    )
    // The layer control of the map waits for the capabilities
    const display = () =>
      h(Suspense, null, {
        default: () => h(DashboardDisplay, { dashboard: shownDashboard.value }),
      })
    return () =>
      frame(props as FrameProps, () => h('div', layoutAttributes(), display()))
  },
})

const emptyView = { render: () => null }
const nodePath = '/topology/:topologyId?/node/:nodeId*'
// The routes of the app that the stories use, with their names in the app
const topologyRoutes: (RouteRecordRaw & { name: string })[] = [
  { path: `${nodePath}/dashboard`, name: 'TopologyDashboard' },
  { path: `${nodePath}/series/:plotId?`, name: 'TopologyTimeSeries' },
  { path: `${nodePath}/reports`, name: 'TopologyReports' },
  { path: `${nodePath}/dynamicreport`, name: 'TopologyDynamicReports' },
  { path: `${nodePath}/ssd/:panelId?`, name: 'TopologySchematicStatusDisplay' },
  {
    path: `${nodePath}/map/:layerName?`,
    name: 'TopologySpatialDisplay',
    // The same page with a location, as in the app
    children: [
      {
        path: 'location/:locationIds',
        name: 'TopologySpatialDisplayWithLocation',
        component: emptyView,
      },
    ],
  },
].map((route) => ({ ...route, component: emptyView }))

/**
 * A dashboard and the full displays of its panels, with the routes of the
 * app. The full display of the map is the map itself; of the other panels
 * only the route is shown, or with `realDisplays` the dynamic report and the
 * schematic themselves. `path` is the path to start at, `leafButtons`
 * addresses the nodes together with their parent. "Location" is a click on
 * a location of the map: another entry in the history, the same display.
 * "Other node" is a click in the navigation: another node with the same
 * display, without a query, in the view that is there; there it leads back.
 * "Map without a layer" is such a click too. `links` are other clicks in the
 * navigation: a button for each path.
 */
export const FullDisplay = defineComponent({
  props: {
    ...panelsProps,
    map: { type: Boolean, default: true },
    path: { type: String, default: undefined },
    leafButtons: { type: Boolean, default: false },
    realDisplays: { type: Boolean, default: false },
    links: { type: Array<string>, default: () => [] },
  },
  setup(props) {
    const { shownDashboard, layoutAttributes } = usePanelsStory(
      props as PanelsProps,
    )
    // As the app does
    useTimeOfAddress()
    if (props.realDisplays) defineCustomElements(globalThis.window)
    // The gallery app already has a router; the story adds its routes to it
    const router = useRouter()
    for (const route of topologyRoutes) {
      if (!router.hasRoute(route.name)) router.addRoute(route)
    }
    const route = router.currentRoute
    const isReady = ref(false)
    const start =
      props.path ??
      router.resolve({
        name: 'TopologyDashboard',
        params: {
          topologyId: 'story',
          nodeId: props.leafButtons
            ? ['south', 'story-dashboard-node']
            : ['story-dashboard-node'],
        },
      }).fullPath
    void router.replace(start).then(() => {
      isReady.value = true
    })
    const openFullDisplay = useOpenFullDisplay()

    const dashboardDisplay = () =>
      h(DashboardDisplay, {
        dashboard: shownDashboard.value,
        onFullDisplay: openFullDisplay,
      })
    const mapDisplay = () =>
      h(SpatialDisplay, {
        layerName: [route.value.params.layerName].flat()[0],
        topologyNode:
          shownNode() ?? useTopologyNodesStore().getNodeById('coast'),
      })
    const shownNode = () => {
      const nodeId = [route.value.params.nodeId].flat().at(-1)
      return nodeId ? useTopologyNodesStore().getNodeById(nodeId) : undefined
    }
    const realDisplay = () => {
      const node = shownNode()
      if (!props.realDisplays || !node) return undefined
      if (route.value.name === 'TopologyDynamicReports') {
        return h(DynamicReportDisplayView, { topologyNode: node })
      }
      if (route.value.name === 'TopologySchematicStatusDisplay') {
        return h(SchematicStatusDisplay, {
          panelId: node.scadaPanelId,
          groupId: node.id,
        })
      }
      return undefined
    }
    // The nodes with the same display that the navigation leads to
    const otherNodes: Record<
      string,
      { nodeId: string; layerName?: string; panelId?: string }[]
    > = {
      TopologyDashboard: [
        { nodeId: 'other-dashboard-node' },
        { nodeId: 'story-dashboard-node' },
      ],
      TopologySpatialDisplay: [
        { nodeId: 'sea', layerName: 'waves' },
        { nodeId: 'coast', layerName: 'currents' },
      ],
      TopologyDynamicReports: [
        { nodeId: 'river-south' },
        { nodeId: 'river-overview' },
      ],
      TopologySchematicStatusDisplay: [
        { nodeId: 'pumps-south' },
        { nodeId: 'pumps', panelId: 'pumps' },
      ],
    }
    const showNode = (name: string, nodeId: string, params: object = {}) =>
      router.push({
        name,
        params: { topologyId: 'story', nodeId: [nodeId], ...params },
      })
    const showOtherNode = () => {
      const name = String(route.value.name)
      const shown = [route.value.params.nodeId].flat().at(-1)
      const other = otherNodes[name]?.find(({ nodeId }) => nodeId !== shown)
      if (!other) return
      const { nodeId, ...params } = other
      return showNode(name, nodeId, params)
    }
    const showMapWithoutLayer = () =>
      showNode('TopologySpatialDisplay', 'webcam', { layerName: '' })
    const display = () => {
      if (route.value.name === 'TopologyDashboard') return dashboardDisplay()
      if (isMapRoute()) return mapDisplay()
      return realDisplay() ?? h('p', 'Full display')
    }
    // With and without a location it is the same map, as in the app
    const isMapRoute = () =>
      String(route.value.name).startsWith('TopologySpatialDisplay')
    const displayKey = () => (isMapRoute() ? 'map' : String(route.value.name))
    const showLocation = () =>
      router.push({
        name: 'TopologySpatialDisplayWithLocation',
        params: { ...route.value.params, locationIds: 'buoy' },
        query: route.value.query,
      })
    const content = () => [
      h('div', { class: 'tw:flex tw:items-center tw:gap-2' }, [
        h(DashboardBackLink, { topologyId: 'story' }),
        h('button', { onClick: () => router.back() }, 'Browser back'),
        h('button', { onClick: () => router.forward() }, 'Browser forward'),
        h(
          'button',
          { onClick: () => router.push({ path: route.value.path }) },
          'Elsewhere',
        ),
        h('button', { onClick: showLocation }, 'Location'),
        h('button', { onClick: showOtherNode }, 'Other node'),
        h('button', { onClick: showMapWithoutLayer }, 'Map without a layer'),
        props.links.map((path) =>
          h('button', { onClick: () => router.push(path) }, path),
        ),
        h('output', { 'data-testid': 'route' }, route.value.fullPath),
      ]),
      h('div', layoutAttributes(), [
        h(Suspense, { key: displayKey() }, { default: display }),
      ]),
    ]
    return () =>
      frame(props as FrameProps, () => (isReady.value ? content() : []))
  },
})

/**
 * A dashboard as a page of the router, with the routes of the app: the
 * displays in its panels are asked before the page is left, as in the app.
 * "Go away" is a link to another page, "Browser back" the back button of
 * the browser.
 */
export const Routed = defineComponent({
  props: panelsProps,
  setup(props) {
    const { shownDashboard, layoutAttributes } = usePanelsStory(
      props as PanelsProps,
    )
    const router = useRouter()
    const openFullDisplay = useOpenFullDisplay()
    // A plain function would be a lazy loaded page for the router
    const DashboardPage = defineComponent({
      setup: () => () =>
        h('div', layoutAttributes(), [
          h(Suspense, null, {
            default: () =>
              h(DashboardDisplay, {
                dashboard: shownDashboard.value,
                onFullDisplay: openFullDisplay,
              }),
          }),
        ]),
    })
    const OtherPage = defineComponent({
      setup: () => () => h('p', 'Other page'),
    })
    for (const route of topologyRoutes) {
      if (router.hasRoute(route.name)) continue
      const isDashboard = route.name === 'TopologyDashboard'
      router.addRoute({
        path: route.path,
        name: route.name,
        component: isDashboard ? DashboardPage : OtherPage,
      })
    }
    router.addRoute({ path: '/other', component: OtherPage })
    const isReady = ref(false)
    void router
      .replace({
        name: 'TopologyDashboard',
        params: { topologyId: 'story', nodeId: ['story-dashboard-node'] },
      })
      .then(() => {
        isReady.value = true
      })
    const content = () => [
      h('button', { onClick: () => router.push('/other') }, 'Go away'),
      h('button', { onClick: () => router.back() }, 'Browser back'),
      h(
        'output',
        { 'data-testid': 'route' },
        router.currentRoute.value.fullPath,
      ),
      h(RouterView),
    ]
    return () =>
      frame(props as FrameProps, () => (isReady.value ? content() : []))
  },
})
