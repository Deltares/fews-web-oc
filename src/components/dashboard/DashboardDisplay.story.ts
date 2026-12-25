import {
  computed,
  defineAsyncComponent,
  defineComponent,
  h,
  ref,
  Suspense,
} from 'vue'
import {
  provideHostRefreshContext,
  provideHostWebserviceContext,
} from '@deltares/fews-web-oc-composables'
import type { TopologyNode, WebOCDashboard } from '@deltares/fews-pi-requests'
import { frame, frameProps, type FrameProps } from '@/components/ui/storyFrame'
import { configManager } from '@/services/application-config'
import { useTopologyNodesStore } from '@/stores/topologyNodes'
import { useUserSettingsStore } from '@/stores/userSettings'

const DashboardDisplay = defineAsyncComponent(
  () => import('./DashboardDisplay.vue'),
)

const nodes = [
  {
    id: 'river-overview',
    name: 'River overview',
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
  { id: 'pumps', name: 'Pumping station', scadaPanelId: 'pumps' },
  { id: 'feeds', name: 'Data feeds' },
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

/** A dashboard with its panels; `width` is the width of the dashboard in px */
export const Panels = defineComponent({
  props: {
    ...frameProps,
    width: { type: Number, default: 1100 },
    /** Another dashboard with the same panels, to test a change of dashboard */
    dashboardId: { type: String, default: 'story-dashboard' },
    /** The name of the node of the chart and the dynamic report */
    overviewNodeName: { type: String, default: 'River overview' },
    /** The name of the node of the report panel */
    reportNodeName: { type: String, default: 'Bulletin' },
    /** A map in place of the panel without a toolbar */
    map: { type: Boolean, default: false },
    /**
     * With `map`: a schematic in place of the report, in the same group as
     * the map, whose dashboard action opens a location of the map
     */
    mapLocation: { type: Boolean, default: false },
    /** The name of the node of the map; its layer is called Currents */
    mapNodeName: { type: String, default: 'Coast' },
    /**
     * A second report in place of the panel without a toolbar: of another
     * node with the same name, under another parent
     */
    twinReports: { type: Boolean, default: false },
    /** A schematic in place of the panel without a toolbar */
    schematic: { type: Boolean, default: false },
    /** The system monitor in place of the panel without a toolbar */
    systemMonitor: { type: Boolean, default: false },
    layout: { type: String, default: 'framed' },
  },
  setup(props) {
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

    return () =>
      frame(props as FrameProps, () =>
        h(
          'div',
          {
            // The map has its toolbar in the framed layout of the WebOC
            class: 'weboc-layout',
            'data-layout': props.layout,
            style: { height: '560px', width: `${props.width}px` },
          },
          // The layer control of the map waits for the capabilities
          h(Suspense, null, () =>
            h(DashboardDisplay, { dashboard: shownDashboard.value }),
          ),
        ),
      )
  },
})
