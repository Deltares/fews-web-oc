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
import { effectScope, nextTick, shallowRef, type EffectScope } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useThresholdKey } from '@/services/useThresholdKey'
import { useWarningLevelsStore } from '@/stores/warningLevels'

vi.mock('@/lib/fews-config', () => ({
  getResourcesIconsUrl: (resource: string) => `icons/${resource}`,
}))

let pinia: Pinia
let scope: EffectScope
let isFailing: boolean
const getThresholds = vi.fn()

beforeEach(() => {
  isFailing = false
  getThresholds.mockReset()
  // Each node has a level of its own
  getThresholds.mockImplementation(async ({ nodeId }: { nodeId: string }) => {
    if (isFailing) throw new Error('no thresholds')
    const node = {
      id: nodeId,
      levelThresholdWarningLevels: [
        {
          id: 'high',
          name: `High of ${nodeId}`,
          severity: 2,
          icon: 'high.svg',
        },
      ],
      levelThresholdCrossings: [
        {
          locationId: 'a',
          parameterId: 'H',
          warningLevelId: 'high',
          severity: 2,
        },
      ],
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
  provideHostRefreshContext({ systemTick: shallowRef<Date>() })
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
  for (let i = 0; i < 5; i++) {
    await new Promise((resolve) => setTimeout(resolve))
    await nextTick()
  }
  return { key, geojson }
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
})
