import { createPinia, setActivePinia } from 'pinia'
import { effectScope, nextTick, ref } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  DocumentFormat,
  PiWebserviceProvider,
  type TopologyThresholdNode,
  type TopologyThresholdsResponse,
} from '@deltares/fews-pi-requests'
import {
  provideHostRefreshContext,
  provideHostWebserviceContext,
} from '@deltares/fews-web-oc-composables'
import { useWarningLevelsStore } from '@/stores/warningLevels'

async function flushPromises() {
  await Promise.resolve()
  await Promise.resolve()
  await nextTick()
}

function createThresholdNode(id: string): TopologyThresholdNode {
  return {
    id,
    name: `Node ${id}`,
    levelThresholdWarningLevels: [
      {
        id: 'normal',
        name: 'Normal',
        severity: 0,
        parameterWarningLevelCount: [{ parameterId: 'H', count: 2 }],
      },
      {
        id: 'high',
        name: 'High',
        severity: 2,
        parameterWarningLevelCount: [
          { parameterId: 'H', count: 3 },
          { parameterId: 'Q', count: 1 },
        ],
      },
    ],
    aggregatedLevelThresholdWarningLevels: [
      { id: 'normal', name: 'Normal', severity: 0, count: 5 },
    ],
    levelThresholdCrossings: [
      {
        locationId: 'loc-1',
        warningLevelId: 'high',
        severity: 2,
      } as NonNullable<
        TopologyThresholdNode['levelThresholdCrossings']
      >[number],
      {
        locationId: 'loc-2',
        warningLevelId: 'high',
        severity: 2,
      } as NonNullable<
        TopologyThresholdNode['levelThresholdCrossings']
      >[number],
    ],
  }
}

describe('useWarningLevelsStore', () => {
  let scope: ReturnType<typeof effectScope>

  beforeEach(() => {
    provideHostWebserviceContext({
      getBaseUrl: () => 'https://example.test/FewsWebServices',
      getAuthorizationHeaders: async () => new Headers(),
    })
    provideHostRefreshContext({
      systemTick: ref<Date | undefined>(undefined),
    })
    scope = effectScope()
    scope.run(() => {
      setActivePinia(createPinia())
    })
  })

  afterEach(() => {
    scope.stop()
    provideHostWebserviceContext(undefined as never)
    provideHostRefreshContext(undefined as never)
    vi.restoreAllMocks()
  })

  it('does not fetch when nodeId is undefined', async () => {
    const getTopologyThresholds = vi.spyOn(
      PiWebserviceProvider.prototype,
      'getTopologyThresholds',
    )

    const store = scope.run(() => useWarningLevelsStore())!
    await flushPromises()

    expect(getTopologyThresholds).not.toHaveBeenCalled()
    expect(store.thresholds).toBeUndefined()
    expect(store.warningLevels).toEqual([])
    expect(store.crossings).toEqual([])
  })

  it('fetches thresholds for the selected nodeId and derives warning levels and crossings', async () => {
    const node = createThresholdNode('node-1')
    const response: TopologyThresholdsResponse = {
      topologyNodes: [node],
    }
    const getTopologyThresholds = vi
      .spyOn(PiWebserviceProvider.prototype, 'getTopologyThresholds')
      .mockResolvedValue(response)

    const store = scope.run(() => useWarningLevelsStore())!
    store.setTopologyNodeId('node-1')
    await flushPromises()

    expect(getTopologyThresholds).toHaveBeenCalledTimes(1)
    expect(getTopologyThresholds).toHaveBeenCalledWith({
      documentFormat: DocumentFormat.PI_JSON,
      nodeId: 'node-1',
    })
    expect(store.thresholds).toEqual(node)
    expect(store.warningLevels.map((level) => level.id)).toEqual([
      'high',
      'normal',
    ])
    expect(store.warningLevels[0]).toMatchObject({
      id: 'high',
      count: 4,
      locationCount: 2,
    })
    expect(store.warningLevels[1]).toMatchObject({
      id: 'normal',
      count: 2,
      locationCount: 5,
    })
    expect(store.crossings).toHaveLength(2)
  })

  it('clears thresholds without fetching when nodeId is reset to undefined', async () => {
    const getTopologyThresholds = vi
      .spyOn(PiWebserviceProvider.prototype, 'getTopologyThresholds')
      .mockResolvedValue({
        topologyNodes: [createThresholdNode('node-1')],
      })

    const store = scope.run(() => useWarningLevelsStore())!
    store.setTopologyNodeId('node-1')
    await flushPromises()
    expect(store.thresholds?.id).toBe('node-1')

    store.setTopologyNodeId(undefined)
    await flushPromises()

    expect(getTopologyThresholds).toHaveBeenCalledTimes(1)
    expect(store.thresholds).toBeUndefined()
    expect(store.warningLevels).toEqual([])
    expect(store.crossings).toEqual([])
  })

  it('clears previous thresholds when switching nodeId and the request fails', async () => {
    const getTopologyThresholds = vi
      .spyOn(PiWebserviceProvider.prototype, 'getTopologyThresholds')
      .mockResolvedValueOnce({
        topologyNodes: [createThresholdNode('node-1')],
      })
      .mockRejectedValueOnce(new Error('Network error'))

    const store = scope.run(() => useWarningLevelsStore())!
    store.setTopologyNodeId('node-1')
    await flushPromises()
    expect(store.thresholds?.id).toBe('node-1')

    store.setTopologyNodeId('node-2')
    await flushPromises()

    expect(getTopologyThresholds).toHaveBeenCalledTimes(2)
    expect(store.thresholds).toBeUndefined()
    expect(store.warningLevels).toEqual([])
  })
})
