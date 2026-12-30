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
  Suspense,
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
import { i18n, setI18nLanguage } from '@/plugins/i18n'
import { useTaskRunsStore } from '@/stores/taskRuns'
import type { TaskRun } from '@/lib/taskruns'
import { useUserSettingsStore } from '@/stores/userSettings'
import { useAvailableWorkflowsStore } from '@/stores/availableWorkflows'
import { useWarningLevelsStore } from '@/stores/warningLevels'
import { useWorkflowsStore } from '@/stores/workflows'
import SpatialDisplay from './SpatialDisplay.vue'
import 'maplibre-gl/dist/maplibre-gl.css'
import '@/assets/maplibre-override.css'
import '@/styles/layout-framed.css'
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

/** One more than those, with long names */
const longLevels: typeof levels = [
  { ...levels[0], name: 'Aufmerksamkeitsstufe Gelb' },
  { ...levels[1], name: 'Hochwasserwarnung Stufe 2' },
  { ...levels[2], name: 'Extremes Hochwasserereignis' },
  { ...levels[3], name: 'Überflutung des Vorlandes' },
  {
    id: 'alert',
    name: 'Voralarm der Leitstelle',
    severity: 1,
    icon: 'mill.svg',
  },
]
let hasLongLevels = false
const getLevels = () => (hasLongLevels ? longLevels : levels)

interface StoryLocation {
  name: string
  icon?: string
  label?: string
  level?: string
  /** A location with a parent is only drawn where there is room */
  parent?: string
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

/** Pairs of locations with a parent, each with room for only one of the two */
const crowded: StoryLocation[] = [
  { name: 'Dam', icon: 'mill.svg', geometry: point(3) },
  { name: 'Gate', icon: 'weir.svg', parent: 'dam', geometry: point(4) },
  {
    name: 'Sluice',
    icon: 'weir.svg',
    parent: 'dam',
    level: 'watch',
    geometry: point(4.01),
  },
  {
    name: 'Quay',
    icon: 'gauge.svg',
    parent: 'dam',
    level: 'watch',
    geometry: point(5),
  },
  {
    name: 'Pier',
    icon: 'gauge.svg',
    parent: 'dam',
    level: 'extreme',
    geometry: point(5.01),
  },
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

const drawIcon = (colour: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24"><path fill="${colour}" d="M12 2 22 21H2Z"/></svg>`

/**
 * Images are not asked for with fetch: those of the icons get their drawing
 * once they are on the page
 */
function showIconImages(): void {
  new MutationObserver(() => {
    const icons = 'img[src*="/resources/icons/"]'
    for (const image of document.querySelectorAll<HTMLImageElement>(icons)) {
      const colour = colours[new URL(image.src).pathname.split('/').at(-1)!]
      if (!colour) continue
      image.src = `data:image/svg+xml,${encodeURIComponent(drawIcon(colour))}`
    }
  }).observe(document.body, {
    subtree: true,
    childList: true,
    attributeFilter: ['src'],
  })
}

const toId = (name: string) => name.toLowerCase().replaceAll(' ', '-')

/** As the locations request of FEWS gives them */
function toFeatures(locations: StoryLocation[]) {
  return locations.map(
    ({ name, icon, label, level: levelId, parent, geometry }) => {
      const level = getLevels().find(({ id }) => id === levelId)
      return {
        type: 'Feature',
        geometry,
        properties: {
          locationId: toId(name),
          locationName: name,
          shortName: name,
          ...(icon && { iconName: icon }),
          ...(label && { iconLabel: label }),
          ...(parent && { parentLocationId: parent }),
          ...(level && { thresholdSeverity: level.severity }),
          ...(level?.icon && { thresholdIconName: level.icon }),
        },
      }
    },
  )
}

/** Whether the crossings come with their highest value */
let hasPeaks = false
const peak = { maxValue: 215.01, maxValueTime: '2026-01-13T12:00:00Z' }

/** The thresholds answer: `ahead` adds a crossing that the locations lack */
function thresholds(locations: StoryLocation[], ahead: string | undefined) {
  const crossed = [
    ...locations.flatMap(({ name, level }) =>
      level ? [[toId(name), level]] : [],
    ),
    ...(ahead ? [['lock', ahead]] : []),
    ...(hasPeaks ? [['weir', 'watch']] : []),
  ]
  return {
    id: node.id,
    filterLocationsCount: crossed.length,
    levelThresholdWarningLevels: getLevels().map((level) => ({
      ...level,
      parameterWarningLevelCount: [],
    })),
    levelThresholdCrossings: crossed.map(([locationId, warningLevelId]) => ({
      locationId,
      parameterId: 'H',
      warningLevelId,
      severity: getLevels().find(({ id }) => id === warningLevelId)!.severity,
      ...(hasPeaks && peak),
    })),
  }
}

let ahead: string | undefined

/** What a story has besides locations; the layer is as FEWS describes it */
interface StoryLayer {
  title: string
  members: string[]
  periods: string[]
  animated: boolean
  /** With the area of the layer, so that the map can zoom to it */
  hasBox: boolean
}

/** Around the locations, in the metres of the map */
const layerBox = {
  crs: 'EPSG:3857',
  minx: '400000',
  miny: '6700000',
  maxx: '640000',
  maxy: '6900000',
}

/** What FEWS says of the run that is chosen in the story `WithRun` */
function chosenRun() {
  // A test sets this to 'whatIf' or 'outside'
  const { storyRun } = window as { storyRun?: string }
  return {
    id: 'chosen',
    current: false,
    status: 'completed fully successful',
    workflowId: 'made-up',
    time0: '2026-01-05T00:00:00Z',
    outputStartTime: '2026-01-05T00:00:00Z',
    // 'outside': only the first time of the layer is one of the run
    outputEndTime:
      storyRun === 'outside' ? '2026-01-05T00:00:00Z' : '2026-01-05T23:00:00Z',
    topologyAssociations: { layerIds: ['grid'] },
    ...(storyRun === 'whatIf' && {
      whatIfScenarioId: 'spill-1',
      description: 'Spill at the weir',
    }),
  }
}

function capabilities(story: StoryLayer) {
  const { title, members, periods, animated, hasBox } = story
  const times = Array.from({ length: 24 }, (_, hour) =>
    new Date(Date.UTC(2026, 0, 5, hour)).toISOString(),
  )
  const other = { groupName: 'grids', groupTitle: 'Grids', title: 'Other grid' }
  const layer = {
    ...other,
    name: 'grid',
    title,
    onlyGrids: true,
    completelyMissing: false,
    times,
    firstValueTime: times[0],
    lastValueTime: times.at(-1),
    keywordList: [{ forecastTime: times[0] }],
    styles: [{ name: 'blues', title: 'Blues' }],
    ...(members.length > 0 && {
      ensembles: [{ ensembleId: 'made-up', ensembleMemberIds: members }],
    }),
    ...(periods.length > 0 && {
      aggregation: [{ aggregationType: 'accumulation', labels: periods }],
    }),
    ...(animated && { animatedVectors: { numberOfParticles: 10 } }),
    ...(hasBox && { boundingBox: layerBox }),
  }
  return {
    title: 'Story',
    groups: [],
    layers: [layer, { ...other, name: 'other-grid' }],
  }
}

const legend = {
  layerName: 'grid',
  title: 'Blues',
  unit: 'mm',
  legend: [
    { lowerValue: 0, color: '#ffffff' },
    { lowerValue: 5, color: '#88aaff' },
    { lowerValue: 20, color: '#0000ff' },
  ],
}

/**
 * A picture of one colour, half transparent. A test can set `storyPictures` to
 * `wait` or `fail`.
 */
async function picture(): Promise<Response> {
  const { storyPictures } = window as { storyPictures?: string }
  // Until a test asks for the answers that wait
  if (storyPictures === 'wait') {
    return new Promise((resolve) => {
      const answer = () => resolve(picture())
      window.addEventListener('story-answer', answer, { once: true })
    })
  }
  if (storyPictures === 'fail') return new Response('', { status: 500 })
  const canvas = new OffscreenCanvas(8, 8)
  const context = canvas.getContext('2d')!
  context.fillStyle = 'rgb(80 120 255 / 50%)'
  context.fillRect(0, 0, 8, 8)
  return new Response(await canvas.convertToBlob(), {
    headers: { 'Content-Type': 'image/png' },
  })
}

async function answerWms(url: URL, layer: StoryLayer): Promise<Response> {
  const request = url.searchParams.get('request')?.toLowerCase()
  if (request === 'getcapabilities') return Response.json(capabilities(layer))
  if (request === 'getlegendgraphic') return Response.json(legend)
  return picture()
}

/** For tests: what the map draws cannot be read from the page */
const { addLayer } = MapLibreMap.prototype
MapLibreMap.prototype.addLayer = function (...args) {
  Object.assign(window, { storyMap: this })
  return addLayer.apply(this, args)
}

/** What is asked beside the map and its locations */
function answerOther(url: URL): Response {
  if (url.pathname.endsWith('/taskruns')) {
    const ids = new Set(
      url.searchParams.getAll('taskRunIds').join(',').split(','),
    )
    const run = chosenRun()
    const known = [run, { ...run, id: 'current', current: true }]
    return Response.json({
      taskRuns: known.filter(({ id }) => ids.has(id)),
    })
  }
  if (url.pathname.endsWith('/actions')) return Response.json({ results: [] })
  if (url.pathname.endsWith('/parameters')) {
    return Response.json({ timeSeriesParameters: [] })
  }
  return Response.json({})
}

function mockRequests(
  locations: StoryLocation[],
  countOnly: boolean,
  layer?: StoryLayer,
) {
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
        Response.json({
          version: 8,
          sources: {
            credits: {
              type: 'geojson',
              data: { type: 'FeatureCollection', features: [] },
              attribution: '© Map data contributors © Map style makers',
            },
          },
          layers: [{ id: 'credits', type: 'line', source: 'credits' }],
          glyphs,
        }),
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
        new Response(drawIcon(colour), {
          headers: { 'Content-Type': 'image/svg+xml' },
        }),
      )
    }
    if (layer && url.pathname.endsWith('/wms')) {
      return answerWms(url, layer)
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
        Response.json({
          topologyNodes: [
            countOnly
              ? {
                  ...thresholds(locations, ahead),
                  filterLocationsCount: 2,
                  levelThresholdCrossings: undefined,
                }
              : thresholds(locations, ahead),
          ],
        }),
      )
    }
    return Promise.resolve(answerOther(url))
  }) as typeof window.fetch
  return systemTick
}

function getMapStyle(props: Record<string, unknown>): string {
  const { framed, fullWidth, size } = props as {
    framed?: boolean
    fullWidth?: boolean
    size?: [number, number]
  }
  if (size) return `flex: none; width: ${size[0]}px; height: ${size[1]}px`
  // As wide as a test makes it, with the toolbar
  if (framed) return 'flex: none; width: 900px; height: 420px'
  if (fullWidth) return 'position: fixed; inset: 0; max-height: 560px'
  return 'flex: 1 0 320px; min-width: 0; height: 420px'
}

const Scenario = defineComponent({
  props: {
    ...frameProps,
    locations: { type: Array as PropType<StoryLocation[]>, required: true },
    /** From where the locations are on the map */
    minZoom: { type: Number, default: 0 },
    framed: Boolean,
    countOnly: Boolean,
    layer: { type: Object as PropType<StoryLayer>, default: undefined },
    hasOverlays: Boolean,
    hasTaskRuns: Boolean,
    phoneControls: { type: String, default: 'button' },
    /** From side to side, as the map is on a phone */
    fullWidth: Boolean,
    /** The crossings have their highest value, and the weir crosses two */
    hasPeaks: Boolean,
    /** Whether a click on a location opens its chart */
    canClick: { type: Boolean, default: true },
    /** The id of a chosen threshold level */
    level: { type: String, default: undefined },
    /** Width and height of the map in px */
    size: { type: Array as unknown as PropType<[number, number]> },
  },
  setup(props) {
    ahead = undefined
    hasPeaks = props.hasPeaks
    const systemTick = mockRequests(
      props.locations,
      props.countOnly,
      props.layer,
    )
    const userSettings = useUserSettingsStore()
    const layout = userSettings.get('ui.layout')
    if (layout?.type === 'oneOfMultiple') {
      userSettings.add({
        ...layout,
        value: props.framed ? 'framed' : 'classic',
      })
    }

    function setPhoneControls(value: string) {
      const setting = userSettings.get('ui.map.phoneControls')
      if (setting?.type === 'oneOfMultiple') {
        userSettings.add({ ...setting, value })
      }
    }
    setPhoneControls(props.phoneControls)
    const taskRun = {
      workflowId: 'made-up',
      isCurrent: false,
      dispatchTimestamp: null,
      timeZeroTimestamp: Date.UTC(2026, 0, 5),
    }
    useTaskRunsStore().selectedTaskRuns = props.hasTaskRuns
      ? ([
          { ...taskRun, taskRunId: 'run-1' },
          { ...taskRun, taskRunId: 'run-2' },
        ] as TaskRun[])
      : []

    const gridNode: TopologyNode = {
      ...node,
      ...(props.layer && {
        gridDisplaySelection: { groupId: 'grids', plotId: 'grid' },
      }),
    }
    useTopologyNodesStore().nodes = [gridNode]
    useLocationNamesStore().addLocationNames(
      props.locations.map(({ name }) => ({
        locationId: toId(name),
        locationName: name,
        lat: '52',
        lon: '4',
      })),
    )
    const store = useWarningLevelsStore()
    store.selectedWarningLevelIds = props.level ? [props.level] : []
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
          overlays: props.hasOverlays
            ? [
                {
                  id: 'borders',
                  name: 'Borders',
                  type: 'overLay' as const,
                  visible: false,
                },
              ]
            : defaults.map.overlays,
          locationsLayer: {
            ...locationsLayer,
            singleClickAction: props.canClick,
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
          h(
            'div',
            {
              class: props.framed ? 'weboc-layout' : undefined,
              'data-layout': props.framed ? 'framed' : undefined,
              'data-testid': 'map-host',
              // As wide as a test makes it, with the toolbar
              style: getMapStyle(props),
            },
            [
              h(SpatialDisplay, {
                topologyNode: gridNode,
                layerName: props.layer ? 'grid' : undefined,
                locationIds: locationIds.value,
                settings: settings.value,
                onNavigate: (to: NavigateRoute) => (route.value = to),
              }),
            ],
          ),
          h(
            'aside',
            {
              style: props.fullWidth
                ? 'position: fixed; inset: 560px 0 0; overflow: auto; display: flex; flex-direction: column'
                : 'width: 320px; height: 560px; display: flex; flex-direction: column',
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
              // As a change of the user setting
              ...['button', 'row'].map((value) =>
                h(
                  'button',
                  { onClick: () => setPhoneControls(value) },
                  `Phone controls: ${value}`,
                ),
              ),
              h(
                'button',
                {
                  onClick: () =>
                    (useTaskRunsStore().selectedTaskRuns = [
                      { ...taskRun, taskRunId: 'chosen' },
                    ] as TaskRun[]),
                },
                'Choose a run',
              ),
              // As while a place is picked, when the layer has no controls
              h(
                'button',
                {
                  onClick: () => {
                    const workflows = useWorkflowsStore()
                    workflows.isSelectingCoordinate =
                      !workflows.isSelectingCoordinate
                  },
                },
                'Pick a place',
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
      // The panel of the layer waits for the names of the layers
      return () => h(Suspense, null, { default: () => h(scenario(), props) })
    },
  })
}

export const Thresholds = withRouter(() => h(Scenario, { locations: few }))

/** With areas, a line, a level without an icon and a location far away */
export const Filters = withRouter(() =>
  h(Scenario, { locations: withLabels(mixed) }),
)

/** Point at a location, or go through the list in the locations control */
export const LocationCards = withRouter(() =>
  h(Scenario, { locations: withLabels(mixed), hasPeaks: true }),
)

/** The same from side to side, as on a phone */
export const LocationCardsPhone = withRouter(() =>
  h(Scenario, {
    locations: withLabels(mixed),
    hasPeaks: true,
    fullWidth: true,
  }),
)

/** Where a click on a location opens nothing */
export const LocationCardsNoChart = withRouter(() =>
  h(Scenario, {
    locations: withLabels(mixed),
    hasPeaks: true,
    canClick: false,
  }),
)

export const LocationCardsNoChartPhone = withRouter(() =>
  h(Scenario, {
    locations: withLabels(mixed),
    hasPeaks: true,
    canClick: false,
    fullWidth: true,
  }),
)

export const ZoomRange = withRouter(() =>
  h(Scenario, { locations: few, minZoom: 12 }),
)

const LONG_NAME = 'Expected precipitation of the made-up upper basin model'

/** What the map of a phone can have, each to switch on or off */
export const Phone = defineComponent({
  props: {
    ...frameProps,
    phoneControls: { type: String, default: 'button' },
    grid: { type: Boolean, default: true },
    longName: Boolean,
    members: { type: Number, default: 50 },
    periods: { type: Array as PropType<string[]>, default: () => ['1 hour'] },
    animated: Boolean,
    box: Boolean,
    locations: { type: Boolean, default: true },
    overlays: { type: Boolean, default: true },
    taskRuns: Boolean,
    level: { type: String, default: undefined },
    locale: { type: String, default: 'en-GB' },
  },
  setup(props) {
    void setI18nLanguage(i18n, props.locale)
    const layer: StoryLayer | undefined = props.grid
      ? {
          title: props.longName ? LONG_NAME : 'Precipitation',
          members: Array.from({ length: props.members }, (_, i) => `${i + 1}`),
          periods: props.periods,
          animated: props.animated,
          hasBox: props.box,
        }
      : undefined
    const Routed = withRouter(() =>
      h(Scenario, {
        locations: props.locations ? withLabels(mixed) : [],
        layer,
        hasOverlays: props.overlays,
        hasTaskRuns: props.taskRuns,
        phoneControls: props.phoneControls,
        fullWidth: true,
        level: props.level,
      }),
    )
    return () =>
      h(Routed, { theme: props.theme, density: props.density } as FrameProps)
  },
})

/** With the toolbar above the map, which has the credits as well */
export const Toolbar = withRouter(() =>
  h(Scenario, { locations: withLabels(mixed), framed: true }),
)

export const Crowded = withRouter(() => h(Scenario, { locations: crowded }))

/** FEWS counts the locations, but does not send their crossings */
export const CountOnly = withRouter(() =>
  h(Scenario, { locations: few.slice(2), countOnly: true }),
)

export const ManyLocations = withRouter(() => h(Scenario, { locations: many }))

/** A map of a given size, with crossed levels and a run that can be chosen */
export const WithRun = defineComponent({
  props: {
    width: { type: Number, default: 900 },
    height: { type: Number, default: 420 },
    /** So many levels are crossed, 1, 3 or, with long names, 5 */
    levels: { type: Number, default: 1 },
    longName: Boolean,
    /** Of the levels, in German */
    longLevels: Boolean,
    density: { type: String, default: undefined },
  },
  setup(props) {
    hasLongLevels = props.longLevels
    showIconImages()
    // As the list of current runs has it
    useTaskRunsStore().setCurrentTaskRuns([
      {
        taskRunId: 'current',
        workflowId: 'made-up',
        timeZeroTimestamp: Date.parse('2026-01-05T00:00:00Z'),
        isCurrent: true,
      } as TaskRun,
    ])
    useAvailableWorkflowsStore().workflows = [
      {
        id: 'made-up',
        name: props.longName ? LONG_NAME : 'Reach model',
      },
    ] as never
    const locations = [
      few[1],
      few[0],
      { ...few[3], name: 'Sluice', level: 'extreme' },
      { ...few[2], name: 'Dam', level: 'flood', geometry: point(5.2) },
      { ...few[2], name: 'Lake', level: 'alert', geometry: point(5.4) },
    ].slice(0, props.levels)
    const Routed = withRouter(() =>
      h(Scenario, {
        locations,
        layer: {
          title: 'Precipitation',
          members: [],
          periods: [],
          animated: false,
          hasBox: true,
        },
        size: [props.width, props.height],
      }),
    )
    return () => h(Routed, { density: props.density } as FrameProps)
  },
})
