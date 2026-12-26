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
  type Component,
  type PropType,
} from 'vue'
import { Map as MapLibreMap, setWorkerUrl } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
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
import 'maplibre-gl/dist/maplibre-gl.css'
import '@/assets/maplibre-override.css'
import { getDefaultSettings } from '@/lib/topology/componentSettings'

// The same worker as the app, see src/main.ts
setWorkerUrl(workerUrl)

const node: TopologyNode = {
  id: 'reach',
  name: 'Reach',
  filterIds: ['gauges'],
}

const levels = [
  { id: 'watch', name: 'Watch', severity: 1, icon: 'watch.svg' },
  { id: 'warning', name: 'Warning', severity: 2, icon: 'warning.svg' },
  { id: 'extreme', name: 'Extreme', severity: 3, icon: 'extreme.svg' },
  { id: 'flood', name: 'Flood', severity: 4 },
  { id: 'dry', name: 'No precipitation', severity: 0, icon: 'dry.svg' },
]

interface StoryLocation {
  name: string
  icon?: string
  label?: string
  level?: string
  geometry: GeoJSON.Geometry
}

const point = (lon: number, lat = 52): GeoJSON.Geometry => ({
  type: 'Point',
  coordinates: [lon, lat],
})

const few: StoryLocation[] = [
  { name: 'Bridge', icon: 'gauge.svg', level: 'watch', geometry: point(4) },
  { name: 'Weir', icon: 'weir.svg', level: 'warning', geometry: point(4.5) },
  { name: 'Lock', icon: 'weir.svg', geometry: point(5) },
  { name: 'Mill', icon: 'mill.svg', geometry: point(5.5) },
]

/** All that a filter has to deal with: areas, lines and a level without icon */
const mixed: StoryLocation[] = [
  ...few,
  {
    name: 'Basin',
    level: 'flood',
    geometry: {
      type: 'Polygon',
      coordinates: [
        [
          [4.2, 51.4],
          [5.2, 51.4],
          [5.2, 51.8],
          [4.2, 51.8],
          [4.2, 51.4],
        ],
      ],
    },
  },
  {
    name: 'Canal',
    geometry: {
      type: 'LineString',
      coordinates: [
        [4, 52.4],
        [5.5, 52.5],
      ],
    },
  },
  { name: 'Pump', icon: 'mill.svg', level: 'flood', geometry: point(5, 52.2) },
  { name: 'Harbour', icon: 'gauge.svg', level: 'extreme', geometry: point(40) },
]

const withLabels = (locations: StoryLocation[]) =>
  locations.map((location) => ({
    ...location,
    label: { 'gauge.svg': 'Gauges', 'weir.svg': 'Weirs' }[location.icon ?? ''],
  }))

const many: StoryLocation[] = Array.from({ length: 5000 }, (_, index) => ({
  name: `Station ${index}`,
  icon: few[index % 4].icon,
  level: index % 10 === 0 ? 'warning' : undefined,
  geometry: point(4 + (index % 100) * 0.02, 51 + Math.floor(index / 100) / 50),
}))

const colours: Record<string, string> = {
  'gauge.svg': '#888',
  'weir.svg': '#357',
  'mill.svg': '#753',
  'watch.svg': '#e8d000',
  'warning.svg': '#e87000',
  'extreme.svg': '#d00000',
}

const toId = (name: string) => name.toLowerCase().replaceAll(' ', '-')

/** As the locations request of FEWS gives them */
function toFeatures(locations: StoryLocation[]) {
  return locations.map(({ name, icon, label, level: levelId, geometry }) => {
    const level = levels.find(({ id }) => id === levelId)
    return {
      type: 'Feature',
      geometry,
      properties: {
        locationId: toId(name),
        locationName: name,
        shortName: name,
        ...(icon && { iconName: icon }),
        ...(label && { iconLabel: label }),
        ...(level && { thresholdSeverity: level.severity }),
        ...(level?.icon && { thresholdIconName: level.icon }),
      },
    }
  })
}

/** The thresholds answer: `ahead` adds a crossing that the locations lack */
function thresholds(locations: StoryLocation[], ahead: string | undefined) {
  const crossed = [
    ...locations.flatMap(({ name, level }) =>
      level ? [[toId(name), level]] : [],
    ),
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

/** For tests: what the map draws cannot be read from the page */
const { addLayer } = MapLibreMap.prototype
MapLibreMap.prototype.addLayer = function (...args) {
  Object.assign(window, { storyMap: this })
  return addLayer.apply(this, args)
}

function mockRequests(locations: StoryLocation[]) {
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
    // A base map without anything on it
    if (url.pathname.endsWith('/style.json')) {
      const glyphs = `${window.location.origin}/glyphs/{fontstack}/{range}`
      return Promise.resolve(
        Response.json({ version: 8, sources: {}, layers: [], glyphs }),
      )
    }
    if (url.pathname.startsWith('/glyphs/')) {
      return Promise.resolve(new Response(new ArrayBuffer(0)))
    }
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
        Response.json({
          type: 'FeatureCollection',
          features: toFeatures(locations),
        }),
      )
    }
    if (url.pathname.endsWith('/topology/thresholds')) {
      return Promise.resolve(
        Response.json({ topologyNodes: [thresholds(locations, ahead)] }),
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
  props: {
    ...frameProps,
    locations: { type: Array as PropType<StoryLocation[]>, required: true },
    /** From where the locations are on the map */
    minZoom: { type: Number, default: 0 },
  },
  setup(props) {
    ahead = undefined
    const systemTick = mockRequests(props.locations)

    useTopologyNodesStore().nodes = [node]
    useLocationNamesStore().addLocationNames(
      props.locations.map(({ name }) => ({
        locationId: toId(name),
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
            minZoom: { ...locationsLayer.minZoom, level: props.minZoom },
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
        // The panel is below the map on a narrow screen
        h('div', { style: 'display: flex; flex-wrap: wrap' }, [
          h('div', { style: 'flex: 1 0 320px; height: 420px' }, [
            h(SpatialDisplay, {
              topologyNode: node,
              locationIds: locationIds.value,
              settings: settings.value,
              onNavigate: (to: NavigateRoute) => (route.value = to),
            }),
          ]),
          h(
            'aside',
            {
              style:
                'width: 320px; height: 560px; display: flex; flex-direction: column',
            },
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

/** SpatialDisplay reads the route */
function withRouter(scenario: () => ReturnType<typeof h>): Component {
  return defineComponent({
    props: frameProps,
    setup(props) {
      const app = getCurrentInstance()!.appContext.app
      if (!app.config.globalProperties.$router) {
        app.use(
          createRouter({
            history: createMemoryHistory(),
            routes: [{ path: '/', component: { render: () => null } }],
          }),
        )
      }
      return () => h(scenario(), props)
    },
  })
}

export const Thresholds = withRouter(() => h(Scenario, { locations: few }))

/** With areas, a line, a level without an icon and a location far away */
export const Filters = withRouter(() =>
  h(Scenario, { locations: withLabels(mixed) }),
)

export const ZoomRange = withRouter(() =>
  h(Scenario, { locations: few, minZoom: 12 }),
)

export const ManyLocations = withRouter(() => h(Scenario, { locations: many }))
