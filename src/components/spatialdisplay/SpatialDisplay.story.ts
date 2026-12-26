import { storyServiceUrl } from '@/components/sidepanel/thresholdsStoryService'
import {
  provideHostRefreshContext,
  provideHostWebserviceContext,
} from '@deltares/fews-web-oc-composables'
import type { TopologyNode } from '@deltares/fews-pi-requests'
import {
  computed,
  defineComponent,
  getCurrentInstance,
  h,
  ref,
  shallowRef,
} from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'

import { frame, frameProps, type FrameProps } from '@/components/ui/storyFrame'
import ThresholdsSidePanel from '@/components/sidepanel/ThresholdsSidePanel.vue'
import type { NavigateRoute } from '@/lib/router/types'
import { useLocationNamesStore } from '@/stores/locationNames'
import { useSearchContext } from '@/stores/searchContext'
import { useTopologyNodesStore } from '@/stores/topologyNodes'
import { useWarningLevelsStore } from '@/stores/warningLevels'
import { useWorkflowsStore } from '@/stores/workflows'
import SpatialDisplay from './SpatialDisplay.vue'
import { getDefaultSettings } from '@/lib/topology/componentSettings'

const node: TopologyNode = {
  id: 'reach',
  name: 'Reach',
  filterIds: ['gauges'],
}

const levels = [
  { id: 'watch', name: 'Watch', severity: 1, icon: 'watch.svg' },
  { id: 'warning', name: 'Warning', severity: 2, icon: 'warning.svg' },
  { id: 'extreme', name: 'Extreme', severity: 3, icon: 'extreme.svg' },
  { id: 'dry', name: 'No precipitation', severity: 0, icon: 'dry.svg' },
]

const names = ['Bridge', 'Weir', 'Lock', 'Mill']

const colours: Record<string, string> = {
  'gauge.svg': '#888',
  'watch.svg': '#e8d000',
  'warning.svg': '#e87000',
  'extreme.svg': '#d00000',
}

/** As the locations request of FEWS gives them */
const features = names.map((name, index) => {
  const level = levels[index]
  return {
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [4 + index * 0.5, 52] },
    properties: {
      locationId: name.toLowerCase(),
      locationName: name,
      iconName: 'gauge.svg',
      ...(level && index < 2
        ? { thresholdSeverity: level.severity, thresholdIconName: level.icon }
        : {}),
    },
  }
})

/** The thresholds answer: `ahead` adds a crossing that the locations lack */
function thresholds(ahead: string | undefined) {
  const crossed = [
    ['bridge', 'watch'],
    ['weir', 'warning'],
    ...(ahead ? [['lock', ahead]] : []),
  ]
  return {
    id: node.id,
    filterLocationsCount: crossed.length,
    levelThresholdWarningLevels: levels.map((level) => ({
      ...level,
      parameterWarningLevelCount: [],
    })),
    levelThresholdCrossings: crossed.map(([locationId, warningLevelId]) => ({
      locationId,
      parameterId: 'H',
      warningLevelId,
      severity: levels.find((level) => level.id === warningLevelId)!.severity,
    })),
  }
}

let ahead: string | undefined

function mockRequests() {
  provideHostWebserviceContext({
    getBaseUrl: () => storyServiceUrl,
    getAuthorizationHeaders: () => Promise.resolve(new Headers()),
  })
  const systemTick = ref<Date>()
  provideHostRefreshContext({ systemTick })
  const originalFetch = window.fetch.bind(window)
  window.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(
      input instanceof Request ? input.url : String(input),
      window.location.origin,
    )
    if (!url.pathname.includes('/test-fews/')) {
      return originalFetch(input, init)
    }
    const colour = colours[url.pathname.split('/').at(-1)!]
    if (colour) {
      return Promise.resolve(
        new Response(
          `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24"><path fill="${colour}" d="M12 2 22 21H2Z"/></svg>`,
          { headers: { 'Content-Type': 'image/svg+xml' } },
        ),
      )
    }
    if (url.pathname.endsWith('/locations')) {
      return Promise.resolve(
        Response.json({ type: 'FeatureCollection', features }),
      )
    }
    if (url.pathname.endsWith('/topology/thresholds')) {
      return Promise.resolve(
        Response.json({ topologyNodes: [thresholds(ahead)] }),
      )
    }
    if (url.pathname.endsWith('/parameters')) {
      return Promise.resolve(Response.json({ timeSeriesParameters: [] }))
    }
    return Promise.resolve(Response.json({}))
  }) as typeof window.fetch
  return systemTick
}

const Scenario = defineComponent({
  props: frameProps,
  setup(props) {
    ahead = undefined
    const systemTick = mockRequests()

    useTopologyNodesStore().nodes = [node]
    useLocationNamesStore().addLocationNames(
      names.map((name) => ({
        locationId: name.toLowerCase(),
        locationName: name,
        lat: '52',
        lon: '4',
      })),
    )
    const store = useWarningLevelsStore()
    store.selectedWarningLevelIds = []
    store.scopeChoice = undefined
    store.setTopologyNodeId(node.id)

    const searchContext = useSearchContext()
    const route = shallowRef<NavigateRoute>()
    const locationIds = computed(
      () => route.value?.params?.locationIds as string | undefined,
    )
    const workflowsStore = useWorkflowsStore()
    workflowsStore.isDrawingBoundingBox = false
    const hasControl = ref(true)
    // A new object for each, as the settings of another node are
    const settings = computed(() => {
      const defaults = getDefaultSettings()
      const { locationsLayer } = defaults.map
      return {
        ...defaults,
        map: {
          ...defaults.map,
          locationsLayer: {
            ...locationsLayer,
            locationSearchEnabled: hasControl.value,
          },
        },
      }
    })
    function refresh(level: string) {
      ahead = level
      systemTick.value = new Date()
    }

    return () =>
      frame(props as unknown as FrameProps, () => [
        h('div', { style: 'display: flex; height: 560px' }, [
          h('div', { style: 'flex: 1; min-width: 0' }, [
            h(SpatialDisplay, {
              topologyNode: node,
              locationIds: locationIds.value,
              settings: settings.value,
              onNavigate: (to: NavigateRoute) => (route.value = to),
            }),
          ]),
          h(
            'aside',
            { style: 'width: 320px; display: flex; flex-direction: column' },
            [
              h(ThresholdsSidePanel, {
                topologyNode: node,
                locationIds: locationIds.value,
                onNavigate: (to: NavigateRoute) => (route.value = to),
              }),
              h(
                'button',
                { onClick: () => refresh('warning') },
                'New crossing',
              ),
              h(
                'button',
                { onClick: () => refresh('extreme') },
                'New extreme crossing',
              ),
              // The locations control leaves the map while a box is drawn
              h(
                'button',
                { onClick: () => (workflowsStore.isDrawingBoundingBox = true) },
                'Draw a box',
              ),
              // As at a node that has no locations control
              h(
                'button',
                { onClick: () => (hasControl.value = !hasControl.value) },
                'Toggle the control',
              ),
              // What search offers
              h(
                'output',
                { 'data-testid': 'search' },
                searchContext.items.map((item) => item.label).join(', '),
              ),
            ],
          ),
        ]),
      ])
  },
})

export const Thresholds = defineComponent({
  props: frameProps,
  setup(props) {
    // SpatialDisplay reads the route
    const app = getCurrentInstance()!.appContext.app
    if (!app.config.globalProperties.$router) {
      app.use(
        createRouter({
          history: createMemoryHistory(),
          routes: [{ path: '/', component: { render: () => null } }],
        }),
      )
    }
    return () => h(Scenario, props)
  },
})
