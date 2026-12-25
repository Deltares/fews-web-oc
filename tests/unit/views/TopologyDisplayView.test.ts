// @vitest-environment jsdom
import { createPinia, disposePinia, setActivePinia, type Pinia } from 'pinia'
import { type App, createApp, h, nextTick, ref, Suspense } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PiWebserviceProvider } from '@deltares/fews-pi-requests'
import {
  provideHostRefreshContext,
  provideHostWebserviceContext,
  resetHostRefreshContext,
  resetHostWebserviceContext,
} from '@deltares/fews-web-oc-composables'
import { useWarningLevelsStore } from '@/stores/warningLevels'
import TopologyDisplayView from '@/views/TopologyDisplayView.vue'

const Stub = vi.hoisted(() => ({ default: { render: () => null } }))
vi.mock('@/components/general/LeafNodeButtons.vue', () => Stub)
vi.mock('@/components/DisplayTabs.vue', () => Stub)
vi.mock('@/components/topology/TopologySidebar.vue', () => Stub)
vi.mock('@/components/topology/TopologySidePanel.vue', () => Stub)

const routing = vi.hoisted(() => ({
  query: {} as Record<string, string>,
  replace: vi.fn(),
  push: vi.fn(),
}))
vi.mock('vue-router', () => ({
  useRoute: () => ({ query: routing.query, params: {} }),
  useRouter: () => routing,
  onBeforeRouteUpdate: vi.fn(),
}))
vi.mock('@/services/application-config', () => ({
  configManager: { get: () => 'https://example.test/FewsWebServices' },
}))
vi.mock('@/lib/topology/displayTabs.js', () => ({
  displayTabsForNode: async () => [],
}))
vi.mock('@/lib/capabilities', () => ({
  fetchWmsCapabilitiesHeaders: async () => {},
}))
vi.mock('@/services/useComponentSettings', () => ({
  useComponentSettings: () => ({}),
}))
vi.mock('@/stores/config', () => ({
  useConfigStore: () => ({ getComponentByType: () => undefined }),
}))
vi.mock('@/stores/availableWorkflows', () => ({
  useAvailableWorkflowsStore: () => ({ clearPreferredWorkflowIds: vi.fn() }),
}))
vi.mock('@/stores/nodes', () => ({
  useNodesStore: () => ({ nodeButtons: [] }),
}))
vi.mock('@/stores/searchContext', () => ({
  useSearchContext: () => ({ setTopologyNodes: vi.fn() }),
}))
vi.mock('@/stores/topologyNodes', () => ({
  useTopologyNodesStore: () => ({
    nodes: [],
    fetch: async () => {},
    getNodeById: (id: string) => ({ id }),
    getSubNodesForIds: () => [],
  }),
}))

async function settle() {
  await new Promise((resolve) => setTimeout(resolve))
  await nextTick()
}

describe('TopologyDisplayView warning levels', () => {
  let pinia: Pinia
  let app: App | undefined
  const layoutKey = ref('initial')

  beforeEach(() => {
    provideHostWebserviceContext({
      getBaseUrl: () => 'https://example.test/FewsWebServices',
      getAuthorizationHeaders: async () => new Headers(),
    })
    provideHostRefreshContext({ systemTick: ref<Date>() })
    pinia = createPinia()
    setActivePinia(pinia)
  })

  afterEach(() => {
    app?.unmount()
    app = undefined
    disposePinia(pinia)
    resetHostWebserviceContext()
    resetHostRefreshContext()
    vi.restoreAllMocks()
  })

  // Nested like the app: App.vue keys the layout, which has its own Suspense
  async function mountView() {
    const fetchThresholds = vi
      .spyOn(PiWebserviceProvider.prototype, 'getTopologyThresholds')
      .mockImplementation(async (filter) => ({
        topologyNodes: [{ id: filter.nodeId ?? 'all' }],
      }))
    const Layout = {
      render: () =>
        h(Suspense, null, {
          default: () => h(TopologyDisplayView, { nodeId: 'node-1' }),
        }),
    }
    app = createApp({
      render: () =>
        h(Suspense, null, {
          default: () => h(Layout, { key: layoutKey.value }),
        }),
    })
    app.use(pinia)
    app.component('RouterView', Stub.default)
    app.mount(document.createElement('div'))

    const store = useWarningLevelsStore()
    await vi.waitFor(() => expect(store.thresholds?.id).toBe('node-1'))
    store.selectedWarningLevelIds = ['high']

    const nodeRequests = () =>
      fetchThresholds.mock.calls.filter(([filter]) => filter.nodeId).length
    return { store, nodeRequests }
  }

  it('clears the node and the selection on unmount', async () => {
    const { store } = await mountView()

    app?.unmount()
    app = undefined

    expect(store.nodeId).toBeUndefined()
    expect(store.selectedWarningLevelIds).toEqual([])
  })

  it('sets the node and fetches again after a keyed remount', async () => {
    const { store, nodeRequests } = await mountView()
    expect(nodeRequests()).toBe(1)

    layoutKey.value = 'changed-permissions'
    await settle()

    expect(store.nodeId).toBe('node-1')
    expect(store.thresholds?.id).toBe('node-1')
    expect(store.selectedWarningLevelIds).toEqual([])
    expect(nodeRequests()).toBe(2)
  })
})

describe('TopologyDisplayView navigation', () => {
  afterEach(() => resetHostWebserviceContext())

  it('does not take the report selection to another display', async () => {
    provideHostWebserviceContext({
      getBaseUrl: () => 'https://example.test/FewsWebServices',
      getAuthorizationHeaders: async () => new Headers(),
    })
    provideHostRefreshContext({ systemTick: ref<Date>() })
    vi.spyOn(
      PiWebserviceProvider.prototype,
      'getTopologyThresholds',
    ).mockResolvedValue({ topologyNodes: [] })
    routing.query = { sidePanel: 'share', report: 'Basin', taskRunId: 'run-1' }

    const Display = {
      emits: ['navigate'],
      setup(_: unknown, { emit }: { emit: (e: string, to: object) => void }) {
        emit('navigate', { name: 'SystemMonitor' })
        emit('navigate', { name: 'TimeSeriesDisplay' })
        return () => null
      },
    }
    const app = createApp({
      render: () =>
        h(Suspense, null, {
          default: () => h(TopologyDisplayView, { nodeId: 'node-1' }),
        }),
    })
    app.use(createPinia())
    app.component('RouterView', (_, { slots }) =>
      slots.default?.({ Component: Display }),
    )
    app.mount(document.createElement('div'))
    await settle()

    const calls = [...routing.push.mock.calls, ...routing.replace.mock.calls]
    expect(calls.length).toBeGreaterThan(0)
    for (const [location] of calls) {
      expect(location.query).toEqual({ sidePanel: 'share' })
    }

    app.unmount()
    resetHostRefreshContext()
  })
})
