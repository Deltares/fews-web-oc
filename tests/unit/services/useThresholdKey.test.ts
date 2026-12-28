// @vitest-environment jsdom
import {
  PiWebserviceProvider,
  type Location,
  type TopologyThresholdNode,
} from '@deltares/fews-pi-requests'
import {
  provideHostRefreshContext,
  provideHostWebserviceContext,
  resetHostRefreshContext,
  resetHostWebserviceContext,
} from '@deltares/fews-web-oc-composables'
import type { Feature, FeatureCollection, Point } from 'geojson'
import { createPinia, disposePinia, setActivePinia, type Pinia } from 'pinia'
import {
  effectScope,
  nextTick,
  ref,
  shallowRef,
  type EffectScope,
  type ShallowRef,
} from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { useThresholdKey } from '@/services/useThresholdKey'
import { useWarningLevelsStore } from '@/stores/warningLevels'

vi.mock('@/lib/fews-config', () => ({
  getResourcesIconsUrl: (resource: string) => `icons/${resource}`,
}))

let pinia: Pinia
let scope: EffectScope
let isFailing: boolean
let locationCount: number | undefined
let hasCrossings: boolean
let systemTick: ShallowRef<Date | undefined>
const getThresholds = vi.fn()

beforeEach(() => {
  isFailing = false
  locationCount = 1
  hasCrossings = true
  getThresholds.mockReset()
  // Each node has a level of its own
  getThresholds.mockImplementation(async ({ nodeId }: { nodeId: string }) => {
    if (isFailing) throw new Error('no thresholds')
    const node = {
      id: nodeId,
      filterLocationsCount: locationCount,
      levelThresholdWarningLevels: [
        {
          id: 'high',
          name: `High of ${nodeId}`,
          severity: 2,
          icon: 'high.svg',
        },
      ],
      levelThresholdCrossings: hasCrossings
        ? [
            {
              locationId: 'a',
              parameterId: 'H',
              warningLevelId: 'high',
              severity: 2,
            },
          ]
        : undefined,
    } as unknown as TopologyThresholdNode
    return { topologyNodes: [node] }
  })
  vi.spyOn(
    PiWebserviceProvider.prototype,
    'getTopologyThresholds',
  ).mockImplementation(getThresholds)
  provideHostWebserviceContext({
    getBaseUrl: () => 'https://example.test/FewsWebServices',
    getAuthorizationHeaders: async () => new Headers(),
  })
  systemTick = shallowRef<Date>()
  provideHostRefreshContext({ systemTick })
  pinia = createPinia()
  setActivePinia(pinia)
  scope = effectScope()
})

afterEach(() => {
  scope.stop()
  disposePinia(pinia)
  resetHostWebserviceContext()
  resetHostRefreshContext()
  vi.restoreAllMocks()
})

function location(id: string, isCrossed: boolean): Feature<Point, Location> {
  return {
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [5, 52] },
    properties: {
      locationId: id,
      iconName: 'gauge.svg',
      ...(isCrossed && {
        thresholdSeverity: 2,
        thresholdIconName: 'high.svg',
      }),
    } as Location,
  }
}

async function setup(
  mapNodeId: string,
  { followsLevels = true, isCrossed = true } = {},
) {
  const store = useWarningLevelsStore()
  store.setTopologyNodeId('page')
  const geojson = shallowRef<FeatureCollection<Point, Location>>({
    type: 'FeatureCollection',
    features: [location('a', isCrossed)],
  })
  const key = scope.run(() =>
    useThresholdKey({ geojson, nodeId: mapNodeId, followsLevels }),
  )!
  await flush()
  return { key, geojson, store }
}

async function flush() {
  for (let i = 0; i < 5; i++) {
    await new Promise((resolve) => setTimeout(resolve))
    await nextTick()
  }
}

const askedNodes = () => getThresholds.mock.calls.map(([{ nodeId }]) => nodeId)

describe('useThresholdKey', () => {
  it('has the levels of the overview for its node, to select', async () => {
    const { key } = await setup('page')
    expect(key.value.canSelect).toBe(true)
    expect(key.value.levels).toMatchObject([
      { name: 'High of page', count: 1, isCrossed: true },
    ])
    expect(askedNodes()).toEqual(['page'])
  })

  it('asks for the levels of another node, as in a dashboard', async () => {
    const { key } = await setup('panel', { followsLevels: false })
    expect(key.value.canSelect).toBe(false)
    expect(key.value.levels).toMatchObject([{ name: 'High of panel' }])
    expect(askedNodes()).toEqual(['page', 'panel'])
  })

  it('asks for nothing when the map has no crossing to explain', async () => {
    const { key } = await setup('panel', { isCrossed: false })
    expect(key.value.levels).toEqual([])
    expect(askedNodes()).toEqual(['page'])
  })

  it('keeps the icons of the map when the request fails', async () => {
    isFailing = true
    const { key } = await setup('page')
    expect(key.value.canSelect).toBe(false)
    expect(key.value.levels).toMatchObject([
      { name: '', severity: 2, marks: [{ icon: 'icons/high.svg' }] },
    ])
    expect(key.value.levels[0].count).toBeUndefined()
  })

  it('asks for nothing more when the page goes to another node', async () => {
    const store = useWarningLevelsStore()
    store.setTopologyNodeId('page')
    const nodeId = ref('page')
    const geojson = shallowRef<FeatureCollection<Point, Location>>({
      type: 'FeatureCollection',
      features: [location('a', true)],
    })
    const key = scope.run(() =>
      useThresholdKey({ geojson, nodeId, followsLevels: true }),
    )!
    await flush()
    // The map follows its page a moment later
    store.setTopologyNodeId('next')
    expect(key.value.canSelect).toBe(false)
    await flush()
    nodeId.value = 'next'
    await flush()
    expect(askedNodes()).toEqual(['page', 'next'])
    expect(key.value.levels).toMatchObject([{ name: 'High of next' }])
    // Neither when the user leaves it
    store.setTopologyNodeId(undefined)
    await flush()
    expect(askedNodes()).toEqual(['page', 'next'])
  })

  it('shares the request of a node between the maps of a dashboard', async () => {
    const first = await setup('panel', { followsLevels: false })
    const own = effectScope()
    const second = own.run(() =>
      useThresholdKey({
        geojson: first.geojson,
        nodeId: 'panel',
        followsLevels: false,
      }),
    )!
    await flush()
    const asked = () => askedNodes().filter((id) => id === 'panel').length
    expect(second.value.levels).toMatchObject([{ name: 'High of panel' }])
    expect(asked()).toBe(1)

    systemTick.value = new Date()
    await flush()
    expect(asked()).toBe(2)

    // One goes, the other still has it
    scope.stop()
    systemTick.value = new Date(Date.now() + 60_000)
    await flush()
    expect(second.value.levels).toMatchObject([{ name: 'High of panel' }])
    expect(asked()).toBe(3)

    own.stop()
    systemTick.value = new Date(Date.now() + 120_000)
    await flush()
    expect(asked()).toBe(3)
  })

  it.each([
    [2, undefined],
    [0, 0],
  ])(
    'takes no crossings of %i locations for a count of %s',
    async (locations, count) => {
      locationCount = locations
      hasCrossings = false
      const { key, geojson } = await setup('panel', { followsLevels: false })
      // The map has a crossing that FEWS does not list
      const other = location('a', true)
      other.properties.thresholdSeverity = 3
      geojson.value = { type: 'FeatureCollection', features: [other] }
      const level = key.value.levels.find(({ id }) => id === 'high')!
      expect(level.count).toBe(count)
    },
  )

  it('is loading until the names are there, but not when that fails', async () => {
    let answer = () => {}
    const answered = new Promise<void>((resolve) => (answer = resolve))
    const respond = getThresholds.getMockImplementation()!
    getThresholds.mockImplementation(async (filter) => {
      await answered
      return respond(filter)
    })
    isFailing = true
    const { key } = await setup('panel', { followsLevels: false })
    expect(key.value.isLoading).toBe(true)
    answer()
    await flush()
    expect(key.value.isLoading).toBe(false)
  })
})
