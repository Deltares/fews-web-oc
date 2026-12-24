// @vitest-environment jsdom
import { createPinia, disposePinia, setActivePinia, type Pinia } from 'pinia'
import { nextTick, ref } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  DocumentFormat,
  PiWebserviceProvider,
  type TopologyThresholdNode,
  type TopologyThresholdNodeResponse,
} from '@deltares/fews-pi-requests'
import {
  provideHostRefreshContext,
  provideHostWebserviceContext,
  resetHostRefreshContext,
  resetHostWebserviceContext,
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
  let pinia: Pinia
  let systemTick = ref<Date>()

  beforeEach(() => {
    provideHostWebserviceContext({
      getBaseUrl: () => 'https://example.test/FewsWebServices',
      getAuthorizationHeaders: async () => new Headers(),
    })
    systemTick = ref<Date>()
    provideHostRefreshContext({ systemTick })
    pinia = createPinia()
    setActivePinia(pinia)
  })

  afterEach(() => {
    disposePinia(pinia)
    resetHostWebserviceContext()
    resetHostRefreshContext()
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  it('does not fetch when nodeId is undefined', async () => {
    const getTopologyThresholds = vi.spyOn(
      PiWebserviceProvider.prototype,
      'getTopologyThresholds',
    )

    const store = useWarningLevelsStore()
    await flushPromises()

    expect(getTopologyThresholds).not.toHaveBeenCalled()
    expect(store.thresholds).toBeUndefined()
    expect(store.warningLevels).toEqual([])
    expect(store.crossings).toEqual([])
  })

  it('fetches thresholds for the selected nodeId and derives warning levels and crossings', async () => {
    const node = createThresholdNode('node-1')
    const response: TopologyThresholdNodeResponse = {
      topologyNodes: [node],
    }
    const getTopologyThresholds = vi
      .spyOn(PiWebserviceProvider.prototype, 'getTopologyThresholds')
      .mockResolvedValue(response)

    const store = useWarningLevelsStore()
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

    const store = useWarningLevelsStore()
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

    const store = useWarningLevelsStore()
    store.setTopologyNodeId('node-1')
    await flushPromises()
    expect(store.thresholds?.id).toBe('node-1')

    store.setTopologyNodeId('node-2')
    await flushPromises()

    expect(getTopologyThresholds).toHaveBeenCalledTimes(2)
    expect(store.thresholds).toBeUndefined()
    expect(store.warningLevels).toEqual([])
  })

  it('refreshes on the system tick and not on an interval', async () => {
    vi.useFakeTimers()
    const getTopologyThresholds = vi
      .spyOn(PiWebserviceProvider.prototype, 'getTopologyThresholds')
      .mockResolvedValue({ topologyNodes: [createThresholdNode('node-1')] })

    useWarningLevelsStore().setTopologyNodeId('node-1')
    await vi.advanceTimersByTimeAsync(60 * 60 * 1000)
    expect(getTopologyThresholds).toHaveBeenCalledTimes(1)

    systemTick.value = new Date()
    await vi.advanceTimersByTimeAsync(0)
    expect(getTopologyThresholds).toHaveBeenCalledTimes(2)
  })

  it('refreshes when the page becomes visible again', async () => {
    const getTopologyThresholds = vi
      .spyOn(PiWebserviceProvider.prototype, 'getTopologyThresholds')
      .mockResolvedValue({ topologyNodes: [createThresholdNode('node-1')] })
    const visibility = vi.spyOn(document, 'visibilityState', 'get')

    useWarningLevelsStore().setTopologyNodeId('node-1')
    await flushPromises()

    visibility.mockReturnValue('hidden')
    document.dispatchEvent(new Event('visibilitychange'))
    systemTick.value = new Date()
    await flushPromises()
    expect(getTopologyThresholds).toHaveBeenCalledTimes(1)

    visibility.mockReturnValue('visible')
    document.dispatchEvent(new Event('visibilitychange'))
    await flushPromises()
    expect(getTopologyThresholds).toHaveBeenCalledTimes(2)
  })

  it('keeps the thresholds when a refresh of the same node fails', async () => {
    const getTopologyThresholds = vi
      .spyOn(PiWebserviceProvider.prototype, 'getTopologyThresholds')
      .mockResolvedValueOnce({
        topologyNodes: [createThresholdNode('node-1')],
      })
      .mockRejectedValueOnce(new Error('Network error'))

    const store = useWarningLevelsStore()
    store.setTopologyNodeId('node-1')
    await flushPromises()

    systemTick.value = new Date()
    await flushPromises()

    expect(getTopologyThresholds).toHaveBeenCalledTimes(2)
    expect(store.thresholds?.id).toBe('node-1')
  })

  it('ignores a late response for a previous node', async () => {
    let respondLate!: (response: TopologyThresholdNodeResponse) => void
    vi.spyOn(PiWebserviceProvider.prototype, 'getTopologyThresholds')
      .mockReturnValueOnce(
        new Promise((resolve) => {
          respondLate = resolve
        }),
      )
      .mockResolvedValueOnce({
        topologyNodes: [createThresholdNode('node-2')],
      })

    const store = useWarningLevelsStore()
    store.setTopologyNodeId('node-1')
    store.setTopologyNodeId('node-2')
    await flushPromises()

    respondLate({ topologyNodes: [createThresholdNode('node-1')] })
    await flushPromises()

    expect(store.thresholds?.id).toBe('node-2')
  })

  it('stops requesting once the last topology view is released', async () => {
    const getTopologyThresholds = vi
      .spyOn(PiWebserviceProvider.prototype, 'getTopologyThresholds')
      .mockResolvedValue({ topologyNodes: [createThresholdNode('node-1')] })

    const store = useWarningLevelsStore()
    const release = store.registerTopologyView()
    store.setTopologyNodeId('node-1')
    store.selectedWarningLevelIds = ['high']
    await flushPromises()

    release()
    systemTick.value = new Date()
    document.dispatchEvent(new Event('visibilitychange'))
    await flushPromises()

    expect(getTopologyThresholds).toHaveBeenCalledTimes(1)
    expect(store.thresholds).toBeUndefined()
    expect(store.selectedWarningLevelIds).toEqual([])
  })

  it('keeps the node when a new view is set up before the old one is released', async () => {
    vi.spyOn(
      PiWebserviceProvider.prototype,
      'getTopologyThresholds',
    ).mockResolvedValue({ topologyNodes: [createThresholdNode('node-1')] })

    const store = useWarningLevelsStore()
    const releaseOld = store.registerTopologyView()
    store.setTopologyNodeId('node-1')
    const releaseNew = store.registerTopologyView()
    releaseOld()
    await flushPromises()
    expect(store.thresholds?.id).toBe('node-1')

    releaseNew()
    expect(store.nodeId).toBeUndefined()
  })
})
