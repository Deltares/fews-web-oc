import { defineComponent, h } from 'vue'
import { useRouter, type RouteRecordRaw } from 'vue-router'
import type { TopologyNode } from '@deltares/fews-pi-requests'
import { useTopologyNodesStore } from '@/stores/topologyNodes'
import DisplayTabs from './DisplayTabs.vue'

const component = { render: () => null }

// The routes of the tabs, nested as in src/router
const routes: RouteRecordRaw = {
  path: '/topology/:topologyId?/node/:nodeId*',
  name: 'TopologyDisplay',
  component,
  children: [
    {
      path: 'map/:layerName?',
      name: 'TopologySpatialDisplay',
      component,
      children: [
        {
          path: 'location/:locationIds',
          name: 'TopologySpatialDisplayWithLocation',
          component,
        },
      ],
    },
    { path: 'series/:plotId?', name: 'TopologyTimeSeries', component },
    { path: 'reports', name: 'TopologyReports', component },
  ],
}

// Every tab has a route, also the ones that are not shown
const otherRoutes = [
  'TopologyDashboard',
  'TopologyMicroFrontendDisplay',
  'TopologyDataAnalysisDisplay',
  'TopologyDataDownload',
  'TopologySchematicStatusDisplay',
  'TopologySystemMonitor',
  'TopologyWebDisplay',
  'TopologyDynamicReports',
  'TopologyLogDisplay',
  'TopologyDocumentDisplay',
]

const nodes = [
  {
    id: 'rainfall',
    name: 'Rainfall',
    gridDisplaySelection: { plotId: 'rain' },
    displayGroups: [],
    reportDisplay: { reports: [] },
  },
  { id: 'single', name: 'Only charts', displayGroups: [] },
] as unknown as TopologyNode[]

const story = (nodeId: string, start: string) =>
  defineComponent({
    setup() {
      const router = useRouter()
      router.addRoute(routes)
      for (const name of otherRoutes) {
        router.addRoute({ path: `/${name}`, name, component })
      }
      void router.replace(start)
      useTopologyNodesStore().nodes = nodes

      return () =>
        h('div', { style: 'display: flex; padding: 16px' }, [
          h(DisplayTabs, { nodeId, 'aria-label': 'Node tab selection' }),
          h(
            'output',
            { 'data-testid': 'route', hidden: true },
            router.currentRoute.value.fullPath,
          ),
        ])
    },
  })

export const Default = story(
  'rainfall',
  '/topology/warning/node/rainfall/map/rain',
)
export const WithLocation = story(
  'rainfall',
  '/topology/warning/node/rainfall/map/rain/location/station',
)
export const SingleTab = story('single', '/topology/warning/node/single/series')
