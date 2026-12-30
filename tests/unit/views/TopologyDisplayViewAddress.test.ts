// @vitest-environment jsdom
import { createPinia, disposePinia, setActivePinia, type Pinia } from 'pinia'
import { type App, createApp, h, Suspense } from 'vue'
import { afterEach, beforeEach, expect, test, vi } from 'vite-plus/test'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import {
  provideHostRefreshContext,
  provideHostWebserviceContext,
  resetHostRefreshContext,
  resetHostWebserviceContext,
} from '@deltares/fews-web-oc-composables'
import TopologyDisplayView from '@/views/TopologyDisplayView.vue'

const Stub = vi.hoisted(() => ({ default: { render: () => null } }))
vi.mock('@/components/general/LeafNodeButtons.vue', () => Stub)
vi.mock('@/components/DisplayTabs.vue', () => Stub)
vi.mock('@/components/topology/TopologySidebar.vue', () => Stub)
vi.mock('@/components/topology/TopologySidePanel.vue', () => Stub)

vi.mock('@/services/application-config', () => ({
  configManager: { get: () => 'https://example.test/FewsWebServices' },
}))
vi.mock('@/lib/topology/displayTabs.js', () => ({
  displayTabsForNode: async (node: { id: string }, parentId?: string) => [
    {
      to: {
        name: 'TopologySpatialDisplay',
        params: {
          topologyId: 't',
          nodeId: parentId ? [parentId, node.id] : [node.id],
        },
      },
    },
  ],
}))
vi.mock('@/lib/capabilities', () => ({
  fetchWmsCapabilitiesHeaders: async () => {},
}))
vi.mock('@/services/useComponentSettings', () => ({
  useComponentSettings: () => ({}),
}))
const config = vi.hoisted(() => ({ showLeafNodesAsButtons: false }))
vi.mock('@/stores/config', () => ({
  useConfigStore: () => ({
    getComponentById: () => config,
    getComponentByType: () => config,
  }),
}))
vi.mock('@/stores/availableWorkflows', () => ({
  useAvailableWorkflowsStore: () => ({ clearPreferredWorkflowIds: vi.fn() }),
}))
vi.mock('@/stores/searchContext', () => ({
  useSearchContext: () => ({ setTopologyNodes: vi.fn() }),
}))
vi.mock('@/stores/topologyNodes', () => {
  const leaf = (id: string) => ({ id, name: id, displayGroups: [{}] })
  const parent = { id: 'p', name: 'p', topologyNodes: [leaf('l')] }
  const nodes = [leaf('a'), leaf('b'), parent, ...parent.topologyNodes]
  return {
    useTopologyNodesStore: () => ({
      nodes: [],
      fetch: async () => {},
      getNodeById: (id: string) => nodes.find((node) => node.id === id),
      getParentNodeById: (id: string) => (id === 'l' ? parent : undefined),
      getSubNodesForIds: () => [],
    }),
  }
})
vi.mock('@/stores/warningLevels', () => ({
  useWarningLevelsStore: () => ({
    allNodes: {},
    setAllNodesRequested: vi.fn(),
    setTopologyNodeId: vi.fn(),
    setMenuNodes: vi.fn(),
  }),
}))

let pinia: Pinia
let app: App | undefined

beforeEach(() => {
  config.showLeafNodesAsButtons = false
  provideHostWebserviceContext({
    getBaseUrl: () => 'https://example.test/FewsWebServices',
    getAuthorizationHeaders: async () => new Headers(),
  })
  provideHostRefreshContext({ systemTick: { value: undefined } as never })
  pinia = createPinia()
  setActivePinia(pinia)
})
afterEach(() => {
  app?.unmount()
  app = undefined
  disposePinia(pinia)
  resetHostWebserviceContext()
  resetHostRefreshContext()
})

const query = 'time=2026-02-03T09:00:00Z&period=P1D'
const address = (node: string) => `/topology/t/node/${node}?${query}#legend`
const display = (node: string) =>
  `/topology/t/node/${node}/map?${query}#legend`

async function open(path: string) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        path: '/topology/:topologyId?/node/:nodeId*',
        name: 'TopologyDisplay',
        component: TopologyDisplayView,
        props: ({ params }) => ({
          ...params,
          // These teleport to the page around the view
          hasAppBar: false,
          hasSideBar: false,
        }),
        children: [
          {
            path: 'map',
            name: 'TopologySpatialDisplay',
            component: Stub.default,
          },
        ],
      },
    ],
  })
  await router.push(path)
  app = createApp(() =>
    h(RouterView, null, {
      default: ({ Component }: { Component?: object }) =>
        h(Suspense, null, {
          default: () => (Component ? h(Component) : null),
        }),
    }),
  )
  app.use(pinia)
  app.use(router)
  app.mount(document.createElement('div'))
  return router
}

const shows = (router: Awaited<ReturnType<typeof open>>, path: string) =>
  vi.waitFor(() => expect(router.currentRoute.value.fullPath).toBe(path))

test('keeps the address of a node without its display', async () => {
  const router = await open(address('a'))
  await shows(router, display('a'))

  // To another node of the same view
  await router.push(address('b'))
  await shows(router, display('b'))
})

test.each([
  ['a leaf that is a button', 'l'],
  ['the parent of buttons', 'p'],
])('keeps the address when redirected from %s', async (_, node) => {
  config.showLeafNodesAsButtons = true
  const router = await open(address(node))
  await shows(router, display('p/l'))
})
