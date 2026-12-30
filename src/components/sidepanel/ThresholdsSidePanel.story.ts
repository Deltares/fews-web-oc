import { storyServiceUrl } from './thresholdsStoryService'
import {
  provideHostRefreshContext,
  provideHostWebserviceContext,
} from '@deltares/fews-web-oc-composables'
import type {
  TopologyNode,
  TopologyThresholdNode,
} from '@deltares/fews-pi-requests'
import {
  defineComponent,
  h,
  provide,
  ref,
  shallowRef,
  type PropType,
} from 'vue'

import { frame, frameProps, type FrameProps } from '@/components/ui/storyFrame'
import TopologySidePanel from '@/components/topology/TopologySidePanel.vue'
import type { NavigateRoute } from '@/lib/router/types'
import { useLocationNamesStore } from '@/stores/locationNames'
import { useTopologyNodesStore } from '@/stores/topologyNodes'
import { useWarningLevelsStore } from '@/stores/warningLevels'

const hour = 3_600_000
const at = (hours: number) =>
  new Date(Date.now() + hours * hour + 60_000).toISOString()

const leaf = (id: string, name: string): TopologyNode => ({
  id,
  name,
  filterIds: ['filter'],
})

const topology: TopologyNode[] = [
  {
    id: 'rivers',
    name: 'Rivers',
    topologyNodes: [
      leaf('upper', 'Upper reach'),
      leaf('lower', 'Lower reach with a very long name that needs the space'),
      leaf('quiet', 'Quiet reach'),
      leaf('numbers', 'Numbered levels'),
    ],
  },
  // Locations of its own and a node below with crossings
  { ...leaf('branch', 'Branch'), topologyNodes: [leaf('twig', 'Twig')] },
  // The same, but FEWS does send the levels of the node itself
  { ...leaf('trunk', 'Trunk'), topologyNodes: [leaf('shoot', 'Shoot')] },
  // A count whose nodes are not in the menu
  { ...leaf('stem', 'Stem'), topologyNodes: [leaf('bud', 'Bud')] },
  leaf('unknown', 'Unknown reach'),
  leaf('many', 'Reach with many crossings'),
]

const levels = [
  { id: 'none', name: 'No precipitation', severity: 0 },
  { id: 'watch', name: 'Watch', severity: 1 },
  { id: 'warning', name: '', severity: 2 },
  { id: 'extreme', name: 'Extraordinary state of defence', severity: 3 },
]

function crossing(
  locationId: string,
  warningLevelId: string,
  maxValue: number,
  hours: number,
  parameterId = 'H',
) {
  const severity = levels.find((level) => level.id === warningLevelId)!.severity
  return {
    locationId,
    parameterId,
    warningLevelId,
    severity,
    color: ['#008000', '#426ff5', '#f2f5a9', '#ff0000'][severity],
    icon: '',
    maxValue,
    maxValueTime: at(hours),
  }
}

const upperCrossings = [
  crossing('passed', 'watch', 4.9, -1.5),
  crossing('soon', 'watch', 4.53, 5),
  crossing('both', 'warning', 171.29, 24 * 6),
  crossing('both', 'warning', 171.29, 24 * 6),
  crossing('both', 'watch', 88, 24 * 2, 'Q'),
  crossing('high', 'extreme', 491.54, 24 * 8),
]

const upper = {
  id: 'upper',
  filterLocationsCount: 4,
  levelThresholdWarningLevels: levels.map((level) => ({
    ...level,
    parameterWarningLevelCount: [{ parameterId: 'H', count: -2 }],
  })),
  aggregatedLevelThresholdWarningLevels: [{ ...levels[0], count: 300 }],
  levelThresholdCrossings: upperCrossings,
} as unknown as TopologyThresholdNode

// Levels named with a number, with 6, 1, 0 and 12 locations
const numberedCounts = [6, 1, 0, 12]
const numbered = {
  id: 'numbers',
  filterLocationsCount: 19,
  levelThresholdWarningLevels: numberedCounts.map((_, index) => ({
    id: `n${index + 1}`,
    name: `${index + 1}`,
    severity: index + 1,
    parameterWarningLevelCount: [],
  })),
  levelThresholdCrossings: numberedCounts.flatMap((count, index) =>
    Array.from({ length: count }, (_, location) => ({
      ...crossing(`n${index}-${location}`, 'watch', 1, location + 1),
      warningLevelId: `n${index + 1}`,
      severity: index + 1,
    })),
  ),
} as unknown as TopologyThresholdNode

// So many that the list scrolls: 3 of the highest level, then 8 and 14
const manyCounts = [14, 8, 3]
const many = {
  id: 'many',
  filterLocationsCount: 25,
  levelThresholdWarningLevels: levels.slice(1).map((level) => ({
    ...level,
    parameterWarningLevelCount: [],
  })),
  levelThresholdCrossings: manyCounts.flatMap((count, index) =>
    Array.from({ length: count }, (_, location) =>
      crossing(`m${index}-${location}`, levels[index + 1].id, 1, location + 1),
    ),
  ),
} as unknown as TopologyThresholdNode

const all: TopologyThresholdNode[] = [
  { id: 'rivers', filterLocationsCount: 6 },
  { id: 'upper', filterLocationsCount: 4 },
  { id: 'lower', filterLocationsCount: 3 },
  { id: 'elsewhere', filterLocationsCount: 1 },
  { id: 'twig', filterLocationsCount: 4 },
  { id: 'shoot', filterLocationsCount: 2 },
]

/**
 * A web service with the answers of FEWS: a node without crossings is left out.
 * `answers` changes what the next requests get.
 */
type Answers = 'ok' | 'failed' | 'never'
let answers: Answers = 'ok'

/** The nodes FEWS would answer for a request; without a node: all of them. */
function answeredNodes(nodeId: string | null) {
  if (nodeId === null) return all
  if (nodeId === 'upper') return [upper]
  if (nodeId === 'numbers') return [numbered]
  if (nodeId === 'many') return [many]
  if (nodeId === 'trunk') {
    return [
      {
        ...upper,
        id: 'trunk',
        filterLocationsCount: 0,
        levelThresholdCrossings: [],
      },
    ]
  }
  if (nodeId === 'stem') return [{ id: 'stem', filterLocationsCount: 23 }]
  // As FEWS does for a node it does not know
  if (nodeId === 'unknown') return all
  return all.filter((node) => node.id === nodeId && nodeId === 'rivers')
}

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
    if (url.pathname.endsWith('/parameters')) {
      return Promise.resolve(
        Response.json({
          timeSeriesParameters: [
            { id: 'H', name: 'Water level', unit: 'm' },
            { id: 'Q', name: 'Discharge', unit: 'm³/s' },
          ],
        }),
      )
    }
    if (!url.pathname.endsWith('/topology/thresholds')) {
      return Promise.resolve(Response.json({}))
    }
    if (answers === 'never') return new Promise<Response>(() => {})
    if (answers === 'failed') {
      return Promise.resolve(new Response('', { status: 500 }))
    }
    const nodeId = url.searchParams.get('nodeId')
    const topologyNodes = answeredNodes(nodeId)
    return Promise.resolve(Response.json({ topologyNodes }))
  }) as typeof window.fetch
  return systemTick
}

const Scenario = defineComponent({
  props: {
    ...frameProps,
    /** Without one: a page without a node */
    nodeId: { type: String, default: undefined },
    first: {
      type: String as PropType<Answers>,
      default: 'ok' as Answers,
    },
  },
  setup(props) {
    answers = props.first
    const systemTick = mockRequests()

    const topologyNodesStore = useTopologyNodesStore()
    topologyNodesStore.nodes = topology
    useLocationNamesStore().addLocationNames([
      { locationId: 'passed', locationName: 'Bridge', lat: '0', lon: '0' },
      { locationId: 'soon', locationName: 'Weir', lat: '0', lon: '0' },
      {
        locationId: 'both',
        locationName: 'A gauging station with a long name',
        lat: '0',
        lon: '0',
      },
      { locationId: 'high', locationName: 'Lock', lat: '0', lon: '0' },
    ])

    const store = useWarningLevelsStore()
    store.setMenuNodes(topology)
    store.setAllNodesRequested(true)
    const nodeId = ref<string | undefined>(props.nodeId)
    store.setTopologyNodeId(nodeId.value)
    function openOtherNode() {
      nodeId.value = 'numbers'
      store.setTopologyNodeId(nodeId.value)
    }

    const navigated = ref('')

    // Like the WebOC: the buttons are in a rail, except on a phone
    const rail = shallowRef<HTMLElement | null>(null)
    if (window.innerWidth >= 600) provide('sidePanelRail', rail)

    function refresh(next: Answers) {
      answers = next
      systemTick.value = new Date()
    }

    return () =>
      frame(props as unknown as FrameProps, () => [
        h('div', { style: 'display: flex; height: 560px' }, [
          h('div', { style: 'flex: 1; min-width: 0' }, [
            h(TopologySidePanel, {
              topologyNode: topologyNodesStore.getNodeById(nodeId.value ?? ''),
              showActiveThresholdCrossingsForFilters: true,
              componentSettingsReady: true,
              onNavigate: (to: NavigateRoute) =>
                (navigated.value = `${String(to.name)} ${JSON.stringify(to.params)}`),
            }),
            h('button', { onClick: () => refresh('failed') }, 'Refresh fails'),
            h('button', { onClick: () => refresh('ok') }, 'Refresh works'),
            // Changes what the next request gets, without making one
            h('button', { onClick: () => (answers = 'ok') }, 'Service works'),
            h(
              'button',
              { onClick: () => (answers = 'never') },
              'Service hangs',
            ),
            h('button', { onClick: openOtherNode }, 'Other node'),
            h('output', { 'data-testid': 'navigated' }, navigated.value),
          ]),
          h('div', {
            ref: rail,
            style: 'width: 48px',
          }),
          h('div', {
            id: 'main-side-panel',
            style: 'width: min(400px, 100%); min-width: 0',
          }),
        ]),
      ])
  },
})

function scenario(nodeId?: string, first: Answers = 'ok') {
  return defineComponent({
    props: frameProps,
    setup: (props) => () => h(Scenario, { ...props, nodeId, first }),
  })
}

export const Crossings = scenario('upper')
export const Loading = scenario('upper', 'never')
export const Failed = scenario('upper', 'failed')
export const Nothing = scenario('quiet')
export const NodesBelow = scenario('rivers')
export const NumberedLevels = scenario('numbers')
export const ManyCrossings = scenario('many')
export const Parent = scenario('branch')
export const ParentWithLevels = scenario('trunk')
export const NoNode = scenario()
export const CountOnly = scenario('stem')
export const UnknownNode = scenario('unknown')
