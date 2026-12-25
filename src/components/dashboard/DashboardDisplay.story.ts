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
    id: 'coast',
    name: 'Coast',
    gridDisplaySelection: { plotId: 'currents' },
  },
  {
    id: 'webcam',
    name: 'Webcam at the weir',
    embedUrl: 'about:blank',
  },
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
    /** The name of the node of the report panel */
    reportNodeName: { type: String, default: 'Bulletin' },
    /** A map in place of the panel without a toolbar */
    map: { type: Boolean, default: false },
    /** The name of the node of the map; its layer is called Currents */
    mapNodeName: { type: String, default: 'Coast' },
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
      bulletin: props.reportNodeName,
      coast: props.mapNodeName,
    }
    const storyNodes = nodes.map((node) => ({
      ...node,
      name: names[node.id] ?? node.name,
    }))
    store.nodes = storyNodes
    storyNodes.forEach((node) => store._idToNodeMap.set(node.id, node))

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
