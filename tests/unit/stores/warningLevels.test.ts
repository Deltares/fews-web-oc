// @vitest-environment jsdom
import { createPinia, disposePinia, setActivePinia, type Pinia } from 'pinia'
import { nextTick, ref } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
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
import { useTopologyNodesStore } from '@/stores/topologyNodes'
import { groupByLocation } from '@/lib/thresholds/overview'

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
    // Nothing is under way, so it is not loading
    expect(store.request.status).toBe('idle')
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
    expect(store.thresholds?.id).toBe(node.id)
    expect(store.warningLevels.map((level) => level.id)).toEqual([
      'high',
      'normal',
    ])
    expect(store.warningLevels[0]).toMatchObject({
      id: 'high',
      locationCount: 2,
    })
    expect(store.warningLevels[1]).toMatchObject({
      id: 'normal',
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
})

describe('useWarningLevelsStore: what FEWS says and what it does not', () => {
  let pinia: Pinia
  const systemTick = ref<Date>()

  beforeEach(() => {
    provideHostWebserviceContext({
      getBaseUrl: () => 'https://example.test/FewsWebServices',
      getAuthorizationHeaders: async () => new Headers(),
    })
    provideHostRefreshContext({ systemTick })
    pinia = createPinia()
    setActivePinia(pinia)
    useTopologyNodesStore().nodes = [
      { id: 'leaf', name: 'Leaf', filterIds: ['filter'] },
      { id: 'group', name: 'Group' },
    ]
  })

  afterEach(() => {
    disposePinia(pinia)
    resetHostWebserviceContext()
    resetHostRefreshContext()
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  const spy = () =>
    vi.spyOn(PiWebserviceProvider.prototype, 'getTopologyThresholds')

  async function open(nodeId: string) {
    const store = useWarningLevelsStore()
    store.setTopologyNodeId(nodeId)
    await flushPromises()
    await flushPromises()
    return store
  }

  async function tick() {
    systemTick.value = new Date(Date.now() + Math.random() * 1000)
    await flushPromises()
    await flushPromises()
  }

  it('has no count while loading and after a failure', async () => {
    spy().mockRejectedValue(new Error('Network error'))
    const store = useWarningLevelsStore()
    store.setTopologyNodeId('leaf')
    expect(store.request.status).toBe('loading')
    expect(store.locationCount).toBeUndefined()

    await flushPromises()
    await flushPromises()
    expect(store.request.status).toBe('failed')
    expect(store.request.checkedAt).toBeUndefined()
    expect(store.locationCount).toBeUndefined()
  })

  it('counts zero when FEWS answers without a node that has locations', async () => {
    spy().mockResolvedValue({ topologyNodes: [] })
    const store = await open('leaf')
    expect(store.kind).toBe('nothing')
    expect(store.locationCount).toBe(0)
    expect(store.request.checkedAt).toBeInstanceOf(Date)
  })

  it('has no count for a node without locations of its own', async () => {
    spy().mockResolvedValue({
      topologyNodes: [{ id: 'group', filterLocationsCount: 23 }],
    })
    const store = await open('group')
    expect(store.kind).toBe('noLevels')
    expect(store.locationCount).toBeUndefined()
  })

  it('does not take the answer of another node', async () => {
    // FEWS answers with every node for a node it does not know
    spy().mockResolvedValue({ topologyNodes: [createThresholdNode('other')] })
    const store = await open('leaf')
    expect(store.thresholds).toBeUndefined()
    expect(store.crossings).toEqual([])
  })

  it('keeps the time of the last answer when a refresh fails', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime('2026-01-01T01:26:00Z')
    const request = spy().mockResolvedValueOnce({
      topologyNodes: [createThresholdNode('leaf')],
    })
    const store = await open('leaf')

    request.mockRejectedValue(new Error('Network error'))
    vi.setSystemTime('2026-01-01T01:56:00Z')
    await tick()

    expect(store.request.stale).toBe(true)
    expect(store.request.checkedAt).toEqual(new Date('2026-01-01T01:26:00Z'))
    expect(store.locationCount).toBe(2)

    request.mockResolvedValue({
      topologyNodes: [createThresholdNode('leaf')],
    })
    await tick()
    expect(store.request.stale).toBe(false)
    expect(store.request.checkedAt).toEqual(new Date('2026-01-01T01:56:00Z'))
  })

  it('does not show the time or rows of an earlier node under a new one', async () => {
    spy()
      .mockResolvedValueOnce({
        topologyNodes: [createThresholdNode('leaf')],
      })
      .mockRejectedValueOnce(new Error('Network error'))
    const store = await open('leaf')

    store.setTopologyNodeId('group')
    expect(store.crossings).toEqual([])
    expect(store.request.checkedAt).toBeUndefined()
    expect(store.request.stale).toBe(false)
    await flushPromises()
    await flushPromises()
    expect(store.request.status).toBe('failed')
  })

  it('counts equal rows once, and a location at its highest level', async () => {
    const node = createThresholdNode('leaf')
    const [first] = node.levelThresholdCrossings!
    node.levelThresholdCrossings!.push(
      { ...first },
      { ...first },
      { ...first, warningLevelId: 'low', severity: 1 },
    )
    node.levelThresholdWarningLevels!.push({
      id: 'low',
      name: 'Low',
      severity: 1,
      parameterWarningLevelCount: [{ parameterId: 'H', count: -2 }],
    })
    spy().mockResolvedValue({ topologyNodes: [node] })
    const store = await open('leaf')

    expect(store.crossings).toHaveLength(3)
    expect(store.locationCount).toBe(2)
    expect(
      store.warningLevels.map((level) => [level.id, level.locationCount]),
    ).toEqual([
      ['high', 2],
      ['low', 0],
      ['normal', 5],
    ])

    // A lower level still finds the location, with all its crossings
    store.selectedWarningLevelIds = ['low']
    expect(store.selectedCrossings.map((c) => c.severity)).toEqual([2, 1])
  })

  it('has no count for an answer without the node', async () => {
    // FEWS answers with every node for a node it does not know
    spy().mockResolvedValue({ topologyNodes: [createThresholdNode('other')] })
    const store = await open('leaf')
    expect(store.kind).toBe('unknown')
    expect(store.locationCount).toBeUndefined()
  })

  it('takes an answer without a list of nodes as a failure', async () => {
    spy().mockResolvedValue({} as TopologyThresholdNodeResponse)
    const store = await open('leaf')
    expect(store.request.status).toBe('failed')
    expect(store.locationCount).toBeUndefined()
  })

  it('stays failed while it tries again', async () => {
    const request = spy().mockRejectedValueOnce(new Error('Network error'))
    const store = await open('leaf')
    expect(store.request.status).toBe('failed')

    request.mockReturnValue(new Promise(() => {}))
    await tick()
    expect(store.request.status).toBe('failed')
    store.request.retry()
    expect(store.request.status).toBe('failed')
    expect(store.request.retrying).toBe(true)
  })

  it('takes the same of two levels of equal severity everywhere', async () => {
    const node = createThresholdNode('leaf')
    const [first] = node.levelThresholdCrossings!
    node.levelThresholdWarningLevels = ['L1', 'L2'].map((id) => ({
      id,
      name: id,
      severity: 1,
      parameterWarningLevelCount: [],
    }))
    // The peak of L1 comes first
    node.levelThresholdCrossings = [
      {
        ...first,
        warningLevelId: 'L2',
        severity: 1,
        maxValueTime: '2999-02-01T00:00:00Z',
      },
      {
        ...first,
        warningLevelId: 'L1',
        severity: 1,
        maxValueTime: '2999-01-01T00:00:00Z',
      },
    ]
    spy().mockResolvedValue({ topologyNodes: [node] })
    const store = await open('leaf')

    const [row] = groupByLocation(store.crossings, Date.now(), store.levelOrder)
    const counted = store.warningLevels.find((level) => level.locationCount)
    expect(row[0].levelId).toBe(counted?.id)
  })

  it('drops the filter on a level that is no longer in the answer', async () => {
    const request = spy().mockResolvedValueOnce({
      topologyNodes: [createThresholdNode('leaf')],
    })
    const store = await open('leaf')
    store.selectedWarningLevelIds = ['high']

    request.mockResolvedValue({ topologyNodes: [] })
    await tick()
    expect(store.selectedWarningLevelIds).toEqual([])
  })
})
