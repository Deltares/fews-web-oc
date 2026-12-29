import { storyServiceUrl } from '@/components/sidepanel/thresholdsStoryService'
import { WMSStreamlineLayer } from '@deltares/webgl-streamline-visualizer'
import {
  provideHostRefreshContext,
  provideHostWebserviceContext,
} from '@deltares/fews-web-oc-composables'
import type { TopologyNode } from '@deltares/fews-pi-requests'
import {
  defineAsyncComponent,
  defineComponent,
  h,
  onUnmounted,
  ref,
  Suspense,
  type PropType,
} from 'vue'
import { useRouter } from 'vue-router'
import { Map as MapLibreMap, setWorkerUrl } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'

import { frame, frameProps, type FrameProps } from '@/components/ui/storyFrame'
import { i18n, setI18nLanguage } from '@/plugins/i18n'
import { LayerKind } from '@/lib/streamlines'
import { getDefaultSettings } from '@/lib/topology/componentSettings'
import type { NavigateRoute } from '@/lib/router'
import { provideMapSync } from '@/services/useMapSync'
import { provideSelectedElevation } from '@/services/useSelectedElevation'
import { useUserSettingsStore } from '@/stores/userSettings'
import { usePickedRunsInAddress } from '@/services/usePickedRunsInAddress'
import { useTaskRunColorsStore } from '@/stores/taskRunColors'
import { useTaskRunsStore } from '@/stores/taskRuns'
import { useWorkflowsStore } from '@/stores/workflows'
import { useAvailableWorkflowsStore } from '@/stores/availableWorkflows'
import type { TaskRun } from '@/lib/taskruns'
import { useSystemTimeStore } from '@/stores/systemTime'
import SpatialDisplay from './SpatialDisplay.vue'
import 'maplibre-gl/dist/maplibre-gl.css'
import '@/assets/maplibre-override.css'
import '@/styles/layout-framed.css'

// The same worker as the app, see src/main.ts
setWorkerUrl(workerUrl)

// The streamlines here stand still. They ask for a next frame after each one,
// and the tests have no graphics card: drawing them all the time leaves the
// page too little time to answer. They are still drawn when the map is.
const { render } = WMSStreamlineLayer.prototype
WMSStreamlineLayer.prototype.render = function () {
  const map = this['map']!
  const { triggerRepaint } = map
  map.triggerRepaint = () => {}
  render.call(this)
  map.triggerRepaint = triggerRepaint
}

type Answer = 'ok' | 'wait' | 'fail'

/** What the made-up web service answers, for the buttons and for tests */
const service = {
  pictures: 'ok' as Answer,
  layers: 'ok' as Answer,
  /** The values at a point */
  values: 'ok' as Answer,
  /** What newer data adds to them */
  added: 0,
  unit: 'mm',
  /** The queries for them */
  valueQueries: [] as Record<string, string>[],
  /** The times of the pictures that were asked for, or the area */
  requests: [] as {
    request: string
    time: string | null
    bbox: string
    aggregation: string | null
    member: string | null
    taskRun: string | null
  }[],
  /** Of newer data */
  lastValueTime: undefined as string | undefined,
  /** The start of a newer current run */
  runStart: undefined as string | undefined,
  /** The T0 of the run to choose */
  chosenStart: '',
  /** Whether the panel knew the chosen run as the current one */
  chosenIsCurrent: undefined as boolean | undefined,
  /** Requests for runs by id fail, or wait */
  runsFail: false,
  runsWait: false,
  /** Requests for the current runs fail, or wait */
  currentRunsFail: false,
  currentRunsWait: false,
  /** The layer is observed: it has no run */
  observed: false,
  /** What FEWS says of the run to choose; without it that is not known */
  chosenRun: undefined as object | undefined,
  /** The node has no data of the run to choose */
  isChosenUnlisted: false,
  /** The current runs of the node, in place of those of the layers with one */
  currentRuns: undefined as object[] | undefined,
  /** The queries for the current runs of the node */
  runQueries: [] as Record<string, string>[],
  /** The answer to a request for velocities, which a test can give */
  velocities: undefined as BodyInit | undefined,
  /** Other times of the layers */
  times: undefined as string[] | undefined,
  /** The times that only the visualiser of streamlines knows */
  visualiserTimes: undefined as string[] | undefined,
  /** For the capabilities that the visualiser of streamlines asks for */
  visualiser: 'ok' as Answer,
  /** How often it has asked for them */
  visualiserRequests: 0,
  /** The levels of the layer with streamlines, when it gets them */
  levels: undefined as { lowerValue?: number; upperValue?: number } | undefined,
  /** The velocities in system units or of a task run */
  otherVelocities: undefined as BodyInit | undefined,
  /** The queries for velocities */
  velocityQueries: [] as Record<string, string>[],
  /** Answers all that waits */
  release: () => {},
  maps: [] as MapLibreMap[],
}
let waiting: (() => void)[] = []
service.release = () => {
  waiting.splice(0).forEach((answer) => answer())
}

const { addLayer } = MapLibreMap.prototype
MapLibreMap.prototype.addLayer = function (...args) {
  if (!service.maps.includes(this)) service.maps.push(this)
  return addLayer.apply(this, args)
}

const hours = Array.from(
  { length: 24 },
  (_, hour) => `2026-12-26T${String(hour).padStart(2, '0')}:00:00Z`,
)
/** Around the reach, in the metres of the map */
const reach = {
  crs: 'EPSG:3857' as const,
  minx: '400000',
  miny: '6700000',
  maxx: '700000',
  maxy: '6900000',
}
const layerOf = (name: string, title: string, more = {}) => ({
  name,
  title,
  groupName: 'sky',
  groupTitle: 'Sky',
  onlyGrids: true,
  times: hours,
  firstValueTime: hours[0],
  lastValueTime: hours.at(-1),
  keywordList: [{ forecastTime: hours[0] }],
  boundingBox: reach,
  ...more,
})
const layers = [
  layerOf('rain', 'Rain'),
  layerOf('snow', 'Snow'),
  layerOf('fog', 'Fog', { completelyMissing: true }),
  layerOf('pond', 'Pond', {
    boundingBox: { ...reach, maxx: '402000', miny: '6898000' },
  }),
  layerOf('polar', 'Polar rain', {
    boundingBox: { ...reach, minx: '9000000', maxx: '9400000' },
  }),
  layerOf('total', 'Rain total', {
    aggregation: [{ aggregationType: 'Accumulation', labels: ['6 hours'] }],
  }),
  layerOf('sums', 'Rain sums', {
    aggregation: [
      { aggregationType: 'Accumulation', labels: ['1 hour', '6 hours'] },
    ],
  }),
  layerOf('classes', 'Rain class'),
  layerOf('members', 'Rain of the members', {
    ensembles: [{ ensembleId: 'spread', ensembleMemberIds: ['1', '2', '3'] }],
  }),
  layerOf('model', 'Rain of the model'),
  // Its legend does not load
  layerOf('plain', 'Plain'),
  layerOf('stations', 'Stations', { onlyGrids: false }),
  layerOf('wind', 'Wind', { animatedVectors: { particleType: 'default' } }),
  layerOf('waves', 'Waves', {
    animatedVectors: { particleType: 'wave-crest' },
  }),
  // Arrows, for which FEWS has a series of the direction and one of the speed
  layerOf('arrows', 'Arrows'),
]

function isOutsideOutput(query: URLSearchParams): boolean {
  const run = service.chosenRun as
    | { id: string; outputStartTime: string; outputEndTime: string }
    | undefined
  if (run?.id !== query.get('taskRunId')) return false
  const time = Date.parse(query.get('time') ?? '')
  return (
    time < Date.parse(run.outputStartTime) ||
    time > Date.parse(run.outputEndTime)
  )
}

/** A shower that moves with the hours, and is lower for a higher member */
async function draw(url: URL): Promise<Response> {
  const width = Number(url.searchParams.get('width'))
  const height = Number(url.searchParams.get('height'))
  const canvas = new OffscreenCanvas(width, height)
  const context = canvas.getContext('2d')!
  // As FEWS does for a time that the chosen run has nothing for
  if (isOutsideOutput(url.searchParams)) {
    const empty = await canvas.convertToBlob()
    return new Response(empty, { headers: { 'Content-Type': 'image/png' } })
  }
  const hour = new Date(url.searchParams.get('time') ?? '').getUTCHours()
  const x = width * (0.2 + (hour / 24) * 0.6)
  const member = Number(url.searchParams.get('ensembleMemberId') ?? 1)
  const y = height * (0.4 + member / 10)
  for (const [radius, colour] of [
    [0.3, '#addfff'],
    [0.2, '#5a7dff'],
    [0.1, '#0000ff'],
  ] as const) {
    context.fillStyle = colour
    context.beginPath()
    context.arc(x, y, height * radius, 0, 2 * Math.PI)
    context.fill()
  }
  const image = await canvas.convertToBlob()
  return new Response(image, { headers: { 'Content-Type': 'image/png' } })
}

function answerWith(
  kind: Answer,
  answer: () => Response | Promise<Response>,
  signal?: AbortSignal | null,
): Promise<Response> {
  const failed = () => new Response('', { status: 500 })
  if (kind !== 'wait') {
    return Promise.resolve(kind === 'ok' ? answer() : failed())
  }
  return new Promise((resolve, reject) => {
    waiting.push(() => resolve(answer()))
    signal?.addEventListener('abort', () =>
      reject(new DOMException('Aborted', 'AbortError')),
    )
  })
}

/** Rain that grows with the hours: 0.5 mm more in each. None from 12 to 13 h */
function valuesAt(query: URLSearchParams): Response {
  const [start, end] = ['startTime', 'endTime'].map((name) =>
    Date.parse(query.get(name) ?? ''),
  )
  const events = hours
    .map((time) => new Date(time))
    .filter((time) => Number(time) >= start && Number(time) <= end)
    .map((time) => ({
      date: time.toISOString().slice(0, 10),
      time: time.toISOString().slice(11, 19),
      value:
        time.getUTCHours() === 12
          ? '-999'
          : `${time.getUTCHours() / 2 + service.added}`,
      flag: '0',
    }))
  const header = {
    missVal: '-999',
    units: service.unit,
    timeStep: { unit: 'second', multiplier: '3600' },
    ensembleMemberId: query.get('ensembleMemberId') ?? undefined,
  }
  if (query.get('layers') === 'arrows') {
    const series = (units: string) => ({
      header: { ...header, units, parameterId: units },
      events,
    })
    return Response.json({
      timeSeries: [series('degrees'), series(service.unit)],
    })
  }
  return Response.json({ timeSeries: [{ header, events }] })
}

/** A picture, or the velocities of streamlines */
function answerMap(url: URL): Response | Promise<Response> {
  const query = url.searchParams
  if (!query.has('convertVectortoRG')) return draw(url)
  const isOther =
    query.get('useDisplayUnits') === 'false' ||
    query.get('elevation') === '5' ||
    query.has('taskRunId')
  return new Response(isOther ? service.otherVelocities : service.velocities)
}

function answerLegend(query: URLSearchParams): Response {
  if (query.get('layers') === 'plain') {
    return new Response('', { status: 500 })
  }
  return Response.json({
    title: 'Classic',
    unit: ['wind', 'waves'].includes(query.get('layers') ?? '') ? 'm/s' : 'mm',
    legend: [
      { lowerValue: 0, color: '#ffffff', label: '0' },
      { lowerValue: 5, color: '#5a7dff', label: '5' },
      { lowerValue: 30, color: '#0000ff', label: '30' },
    ].map((entry) =>
      query.get('layers') === 'classes'
        ? { ...entry, colorSmoothing: false }
        : entry,
    ),
  })
}

/** Only these layers are of a run that FEWS has an id of */
function getRuns() {
  const time0 = service.runStart ?? hours[0]
  return [
    {
      id: `run-${time0.slice(11, 13)}`,
      current: true,
      status: 'completed fully successful',
      workflowId: 'rain',
      time0,
      dispatchTime: '2026-12-25T20:30:00Z',
      outputStartTime: hours[0],
      outputEndTime: hours.at(-1),
      topologyAssociations: { layerIds: ['members', 'model'] },
    },
  ]
}

/** A what-if run of the made-up model */
const scenario = {
  workflowId: 'spill',
  whatIfScenarioId: 'spill-1',
  description: 'Spill at the weir',
}
/** A run of all layers, which has made a picture for each of their times */
const runOfAll = (more: object) => ({
  status: 'completed fully successful',
  workflowId: 'rain',
  time0: hours[0],
  dispatchTime: '2026-12-25T20:30:00Z',
  outputStartTime: hours[0],
  outputEndTime: hours.at(-1),
  topologyAssociations: { layerIds: layers.map(({ name }) => name) },
  ...more,
})

/** What FEWS knows of runs, for a map that has to say what it shows */
const runSituations = {
  /** The chosen run is an older one */
  older: () => {
    service.chosenStart = '2026-12-25T00:00:00Z'
    service.chosenRun = runOfAll({
      id: 'chosen',
      current: false,
      time0: service.chosenStart,
      outputStartTime: service.chosenStart,
    })
  },
  /** The chosen run is a what-if beside the forecast */
  whatIf: () => {
    service.chosenStart = '2026-12-25T00:00:00Z'
    service.chosenRun = runOfAll({
      ...scenario,
      id: 'chosen',
      current: false,
      time0: service.chosenStart,
    })
    service.currentRuns = [runOfAll({ id: 'forecast', current: true })]
  },
  /** An observed layer, which the chosen run did not make */
  observed: () => {
    runSituations.older()
    service.observed = true
    service.chosenRun = {
      ...service.chosenRun,
      topologyAssociations: { layerIds: ['other'] },
    }
  },
  /** Two scenarios are current, and they start together */
  twoScenarios: () => {
    runSituations.scenarios()
    service.currentRuns = ['weir', 'bridge'].map((place) =>
      runOfAll({
        ...scenario,
        description: `Spill at the ${place}`,
        id: place,
        current: true,
      }),
    )
  },
  /** There is nothing else than scenarios, the current one as well */
  scenarios: () => {
    service.chosenStart = '2026-12-25T00:00:00Z'
    service.chosenRun = runOfAll({
      ...scenario,
      id: 'chosen',
      current: false,
      time0: service.chosenStart,
    })
    service.currentRuns = [
      runOfAll({ ...scenario, id: 'scenario', current: true }),
    ]
  },
}

/** A layer of a chosen run has its start, as FEWS answers for that run */
function getRunKeywords(query: URLSearchParams) {
  if (query.get('taskRunId') !== 'chosen') return {}
  return { keywordList: [{ forecastTime: service.chosenStart }] }
}

/** By id, or the current ones of the node */
function answerRuns(query: URLSearchParams) {
  const ids = query.getAll('taskRunIds').flatMap((id) => id.split(','))
  if (ids.length === 0) {
    const current = service.currentRuns ?? getRuns()
    // The list of the panel has the older ones too
    const hasOlder =
      query.has('startDispatchTime') &&
      service.chosenRun &&
      !service.isChosenUnlisted &&
      !service.runsFail &&
      !service.runsWait
    return hasOlder ? [...current, service.chosenRun] : current
  }
  const known = [service.chosenRun, ...(service.currentRuns ?? getRuns())]
  return known.filter((run) => run && ids.includes((run as { id: string }).id))
}

function answerRunsRequest(
  query: URLSearchParams,
  signal?: AbortSignal | null,
): Promise<Response> {
  const ids = query.getAll('taskRunIds')
  const hasIds = ids.length > 0
  service.runQueries.push({
    ...Object.fromEntries(query),
    ...(hasIds && { taskRunIds: ids.join(',') }),
  })
  let kind: Answer = 'ok'
  if (hasIds ? service.runsFail : service.currentRunsFail) kind = 'fail'
  else if (hasIds ? service.runsWait : service.currentRunsWait) kind = 'wait'
  const answer = () => Response.json({ taskRuns: answerRuns(query) })
  return answerWith(kind, answer, signal)
}

/** Pictures, legends and capabilities */
async function answerWms(
  wms: string,
  url: URL,
  signal?: AbortSignal | null,
): Promise<Response> {
  const query = url.searchParams
  if (query.has('convertVectortoRG')) {
    service.velocityQueries.push(Object.fromEntries(query))
  }
  service.requests.push({
    request: wms,
    time: query.get('time'),
    bbox: query.get('bbox') ?? '',
    aggregation: query.get('aggregation'),
    member: query.get('ensembleMemberId'),
    taskRun: query.get('taskRunId'),
  })
  if (wms === 'GetMap') {
    return answerWith(service.pictures, () => answerMap(url), signal)
  }
  if (wms === 'GetLegendGraphic') return answerLegend(query)
  if (wms === 'GetCapabilities') {
    if (query.get('layerType') === 'static') {
      return Response.json({ layers: [], groups: [] })
    }
    const name = query.get('layers')
    const visualiserTimes = query.has('onlyHeaders')
      ? undefined
      : service.visualiserTimes
    const times = visualiserTimes ?? service.times
    const asked = layers
      .filter((layer) => !name || layer.name === name)
      .map((layer) => ({
        ...layer,
        ...(times && { times }),
        ...(layer.name === 'wind' && { elevation: service.levels }),
        lastValueTime: service.lastValueTime ?? layer.lastValueTime,
        ...(service.runStart &&
          !query.has('taskRunId') && {
            keywordList: [{ forecastTime: service.runStart }],
          }),
        ...getRunKeywords(query),
        ...(service.observed && {
          keywordList: [{ timeSeriesType: 'external historical' }],
          lastValueTime: '2026-12-26T10:00:00Z',
        }),
      }))
    const answer = () => Response.json({ title: 'Story', layers: asked })
    const isOfVisualiser = name && !query.has('forecastCount')
    if (isOfVisualiser) service.visualiserRequests++
    const layersAnswer = isOfVisualiser ? service.visualiser : service.layers
    return answerWith(name ? layersAnswer : 'ok', answer, signal)
  }
  return Response.json({})
}

function mockRequests(locations: [number, number][]) {
  service.pictures = 'ok'
  service.layers = 'ok'
  service.requests = []
  service.values = 'ok'
  service.valueQueries = []
  service.added = 0
  service.unit = 'mm'
  service.lastValueTime = undefined
  service.runStart = undefined
  service.runQueries = []
  service.chosenRun = undefined
  service.isChosenUnlisted = false
  service.currentRuns = undefined
  service.chosenStart = '2026-12-26T03:00:00Z'
  service.chosenIsCurrent = undefined
  service.runsFail = false
  service.runsWait = false
  service.currentRunsFail = false
  service.currentRunsWait = false
  service.observed = false
  service.velocities = undefined
  service.times = undefined
  service.visualiserTimes = undefined
  service.visualiser = 'ok'
  service.visualiserRequests = 0
  service.levels = undefined
  service.otherVelocities = undefined
  service.velocityQueries = []
  service.maps = []
  waiting = []
  Object.assign(window, { storyService: service })

  provideHostWebserviceContext({
    getBaseUrl: () => storyServiceUrl,
    getAuthorizationHeaders: () => Promise.resolve(new Headers()),
  })
  provideHostRefreshContext({ systemTick: ref<Date>() })
  const originalFetch = window.fetch.bind(window)
  window.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : undefined
    const address = input instanceof Request ? input.url : input
    const url = new URL(address, window.location.origin)
    if (url.pathname.endsWith('/style.json')) {
      return Promise.resolve(
        Response.json({
          version: 8,
          sources: {},
          layers: [
            {
              id: 'land',
              type: 'background',
              paint: { 'background-color': '#e9eaea' },
            },
          ],
        }),
      )
    }
    if (!url.pathname.includes('/test-fews/')) return originalFetch(input, init)

    const query = url.searchParams
    const wms = query.get('request')
    const signal = init?.signal ?? request?.signal
    if (wms) return answerWms(wms, url, signal)
    if (url.pathname.endsWith('/timeseries/grid')) {
      service.valueQueries.push(Object.fromEntries(query))
      return answerWith(service.values, () => valuesAt(query), signal)
    }
    // The highest values, all above the colours
    if (url.pathname.toLowerCase().includes('maxvalues')) {
      const events = hours.map((time) => ({
        date: time.slice(0, 10),
        time: time.slice(11, 19),
        value: '40',
        flag: '0',
      }))
      return Promise.resolve(Response.json({ timeSeries: [{ events }] }))
    }
    if (url.pathname.endsWith('/whatiftemplates')) {
      return Promise.resolve(
        Response.json({
          whatIfTemplates: [{ id: 'spill-template', name: 'Spill template' }],
        }),
      )
    }
    if (url.pathname.endsWith('/taskruns')) {
      return answerRunsRequest(query, signal)
    }
    if (url.pathname.endsWith('/locations')) {
      return Promise.resolve(
        Response.json({
          type: 'FeatureCollection',
          features: locations.map((coordinates, index) => ({
            type: 'Feature',
            geometry: { type: 'Point', coordinates },
            properties: {
              locationId: `gauge-${index}`,
              locationName: `Gauge ${index}`,
            },
          })),
        }),
      )
    }
    return Promise.resolve(Response.json({}))
  }) as typeof window.fetch
}

const nodeBoxes = {
  basin: { ...reach, minx: '200000', maxx: '900000', miny: '6600000' },
  far: { ...reach, minx: '9000000', maxx: '9400000' },
}

const RunsPanel = defineAsyncComponent(
  () => import('@/components/compare/NonCurrentDataPanel.vue'),
)
const SharePanel = defineAsyncComponent(
  () => import('@/components/share/ShareMenu.vue'),
)

/** Opens an address and keeps its runs, as src/App.vue does */
const RunsInAddress = defineComponent({
  props: { address: { type: String, required: true } },
  emits: ['open'],
  setup(props, { emit }) {
    usePickedRunsInAddress()
    void useRouter()
      .push(props.address)
      .then(() => emit('open'))
    onUnmounted(() => useTaskRunsStore().clearPicks())
    return () => undefined
  },
})

/** A map of a node, with buttons for what its web service answers */
export const Default = defineComponent({
  props: {
    ...frameProps,
    layer: { type: String, default: 'rain' },
    box: { type: String as PropType<keyof typeof nodeBoxes>, default: '' },
    locations: {
      type: Array as PropType<[number, number][]>,
      default: () => [],
    },
    framed: Boolean,
    /** With the tools to measure and draw */
    canMeasure: Boolean,
    locale: { type: String, default: 'en-GB' },
    /** So many maps that move together */
    maps: { type: Number, default: 1 },
    height: { type: Number, default: 420 },
    /** As a small panel of a dashboard, in px */
    width: { type: Number, default: undefined },
    /** Whether the configuration has charts of a point */
    canDoubleClick: { type: Boolean, default: true },
    /** With the controls of the layer, which wait for the list of layers */
    hasLayerControls: Boolean,
    /** The layer `wind` has levels, so the map has a slider for them */
    hasLevels: Boolean,
    /** What FEWS knows of the runs, see `runSituations` */
    runs: {
      type: String as PropType<keyof typeof runSituations>,
      default: undefined,
    },
    /** Opened at this address, with the picked runs in it */
    address: { type: String, default: undefined },
    /** What happens to the request for the runs of the address */
    runsAnswer: { type: String as PropType<Answer>, default: 'ok' },
    /** The side panel beside the map */
    panel: {
      type: String as PropType<'runs' | 'share'>,
      default: undefined,
    },
  },
  setup(props) {
    mockRequests(props.locations)
    service.levels = props.hasLevels
      ? { lowerValue: -50, upperValue: 0 }
      : undefined
    useAvailableWorkflowsStore().workflows = [
      { id: 'rain', name: 'Reach model' },
      ...(props.runs && props.runs !== 'older'
        ? [
            {
              id: 'spill',
              name: 'Spill model',
              whatIfTemplateId: 'spill-template',
            },
          ]
        : []),
    ] as never
    if (props.runs) runSituations[props.runs]()
    service.runsFail = props.runsAnswer === 'fail'
    service.runsWait = props.runsAnswer === 'wait'
    void setI18nLanguage(i18n, props.locale)
    const systemTime = useSystemTimeStore()
    const userSettings = useUserSettingsStore()
    userSettings.preferredLayerKind = null
    const layout = userSettings.get('ui.layout')
    if (layout?.type === 'oneOfMultiple') {
      userSettings.add({
        ...layout,
        value: props.framed ? 'framed' : 'classic',
      })
    }
    const measuring = userSettings.get('ui.map.measuringTools')
    if (measuring?.type === 'boolean') {
      userSettings.add({ ...measuring, value: props.canMeasure })
    }
    provideMapSync()
    // As the panels of a dashboard group share it
    const sharedElevation = provideSelectedElevation()

    const layerName = ref(props.layer)
    const box = ref<string>(props.box)
    const nodeId = ref('reach')
    const settings = getDefaultSettings()
    settings.map.wmsLayer.doubleClickAction = props.canDoubleClick
    // Where the chart was asked for, as the router would have it
    const chart = ref<NavigateRoute['params']>()
    const getNode = (): TopologyNode => ({
      id: nodeId.value,
      name: 'Reach',
      ...(props.locations.length > 0 && { filterIds: ['gauges'] }),
      ...(layerName.value && {
        gridDisplaySelection: { plotId: layerName.value },
      }),
      boundingBox: nodeBoxes[box.value as keyof typeof nodeBoxes],
    })
    const choices: [string, () => void][] = [
      ['Pictures come', () => (service.pictures = 'ok')],
      ['Pictures wait', () => (service.pictures = 'wait')],
      ['Pictures fail', () => (service.pictures = 'fail')],
      ['Layers fail', () => (service.layers = 'fail')],
      ['Layers come', () => (service.layers = 'ok')],
      ['Values come', () => (service.values = 'ok')],
      ['Values wait', () => (service.values = 'wait')],
      ['Values fail', () => (service.values = 'fail')],
      ['Answer now', () => service.release()],
      [
        'Newer data',
        () => {
          service.lastValueTime = '2026-12-27T00:00:00Z'
          systemTime.lastSyncAttemptAt = new Date()
        },
      ],
      ['Refresh', () => (systemTime.lastSyncAttemptAt = new Date())],
      [
        'Newer run',
        () => {
          service.runStart = '2026-12-26T06:00:00Z'
          systemTime.lastSyncAttemptAt = new Date()
        },
      ],
      [
        'Choose a run',
        () => {
          useTaskRunsStore().selectedTaskRuns = [
            {
              taskRunId: 'chosen',
              workflowId: 'rain',
              timeZeroTimestamp: Date.parse(service.chosenStart),
              isCurrent: service.chosenIsCurrent,
            } as TaskRun,
          ]
        },
      ],
      [
        'Pick a place',
        () => {
          const workflows = useWorkflowsStore()
          workflows.isSelectingCoordinate = !workflows.isSelectingCoordinate
        },
      ],
      ['Levels', () => (service.levels = { lowerValue: 0, upperValue: 10 })],
      ['Levels up to 10', () => (service.levels = { upperValue: 10 })],
      ['Level of the group', () => (sharedElevation.value = 5)],
      ['Visualiser waits', () => (service.visualiser = 'wait')],
      ['System units', () => (userSettings.useDisplayUnits = false)],
      [
        'Task run',
        () => useTaskRunsStore().toggleTaskRun({ taskRunId: 'run-1' } as never),
      ],
      // The capabilities are renewed, after which the map draws as preferred
      ...(['Colours', 'Lines'] as const).map((name): [string, () => void] => [
        `Draw ${name}`,
        () => {
          userSettings.preferredLayerKind =
            name === 'Lines' ? LayerKind.Streamline : LayerKind.Static
          service.lastValueTime = `2026-12-27T0${name.length}:00:00Z`
          systemTime.lastSyncAttemptAt = new Date()
        },
      ]),
      ...layers.map(({ name, title }): [string, () => void] => [
        `Layer ${title}`,
        () => (layerName.value = name),
      ]),
      [
        'Far node',
        () => {
          nodeId.value = 'far'
          box.value = 'far'
        },
      ],
      [
        'Far node and layer',
        () => {
          nodeId.value = 'far'
          box.value = 'far'
          layerName.value = 'polar'
        },
      ],
    ]

    const getDisplay = () =>
      h(SpatialDisplay, {
        topologyNode: getNode(),
        layerName: layerName.value,
        settings,
        onNavigate: (to: NavigateRoute) => (chart.value = to.params),
      })

    const router = useRouter()
    const isMapShown = ref(true)
    const isAtAddress = ref(props.address === undefined)
    if (props.address !== undefined) {
      const colors = useTaskRunColorsStore()
      colors.clearColors()
      colors.colors = ['#2e7d32', '#ffa000', '#8e24aa']
      choices.push(
        ['Charts', () => (isMapShown.value = false)],
        ['Map', () => (isMapShown.value = true)],
      )
    }
    const getPanel = () =>
      h(
        'div',
        {
          'data-testid': 'panel',
          style: 'width: 360px; max-width: 100%; height: 100%',
        },
        h(props.panel === 'share' ? SharePanel : RunsPanel, {
          ...(props.panel === 'runs' && { topologyNode: getNode() }),
        }),
      )

    return () =>
      frame(props as unknown as FrameProps, () => [
        h(
          'output',
          { 'data-testid': 'address', hidden: true },
          router.currentRoute.value.fullPath,
        ),
        h(
          'div',
          {
            class: props.framed ? 'weboc-layout' : undefined,
            'data-layout': props.framed ? 'framed' : undefined,
            'data-testid': 'map-host',
            style: {
              display: 'flex',
              height: `${props.height}px`,
              width: props.width && `${props.width}px`,
            },
          },
          [
            // Before the map, as the app is there before its pages
            props.address !== undefined &&
              h(RunsInAddress, {
                address: props.address,
                onOpen: () => (isAtAddress.value = true),
              }),
            ...Array.from(
              {
                length: isMapShown.value && isAtAddress.value ? props.maps : 0,
              },
              (_, key) =>
                h('div', { key, style: 'flex: 1; min-width: 0' }, [
                  props.hasLayerControls
                    ? h(Suspense, null, { default: getDisplay })
                    : getDisplay(),
                ]),
            ),
            props.panel && isAtAddress.value && getPanel(),
          ],
        ),
        h(
          'div',
          {
            style: 'display: flex; flex-wrap: wrap; gap: 4px; margin-top: 8px',
          },
          choices.map(([name, onClick]) => h('button', { onClick }, name)),
        ),
        h(
          'div',
          { 'data-testid': 'chart' },
          Object.values(chart.value ?? {}).join(),
        ),
      ])
  },
})
