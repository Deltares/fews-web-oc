// @vitest-environment jsdom
import type { Location, TopologyNode } from '@deltares/fews-pi-requests'
import type { SsdGetCapabilitiesResponse } from '@deltares/fews-ssd-requests'
import { createPinia, setActivePinia } from 'pinia'
import { createApp, nextTick, type App } from 'vue'
import { createI18n } from 'vue-i18n'
import {
  createMemoryHistory,
  createRouter,
  type RouteRecordRaw,
  type Router,
} from 'vue-router'
import { afterEach, beforeEach, describe, expect, it } from 'vite-plus/test'

import type { WebOcComponent } from '@/lib/fews-config/types'
import de from '@/locales/de.json'
import en from '@/locales/en.json'
import { useConfigStore } from '@/stores/config'
import { useLocationNamesStore } from '@/stores/locationNames'
import { useSsdPanelTitlesStore } from '@/stores/ssdPanelTitles'
import { useTopologyNodesStore } from '@/stores/topologyNodes'
import { usePageName, type PageName } from './index'

const component = { render: () => null }

const route = (path: string, name: string, children?: RouteRecordRaw[]) =>
  ({ path, name, component, children }) as RouteRecordRaw

const routes = [
  route('/', 'Default'),
  route('/about', 'About'),
  route('/login', 'Login'),
  route('/auth/callback', 'AuthCallback'),
  route('/systemmonitor', 'SystemMonitor'),
  route('/map/:layerName?', 'SpatialDisplay'),
  route('/ssd/:groupId?/:panelId?', 'SchematicStatusDisplay'),
  route('/resources/:path?', 'HtmlDisplay'),
  route('/series/node/:nodeId?/:plotId?', 'TimeSeriesDisplay'),
  route('/topology/:topologyId?/node/:nodeId*', 'TopologyDisplay', [
    route('series/:plotId?', 'TopologyTimeSeries'),
    route('dashboard', 'TopologyDashboard'),
    route('documents/:productKey?', 'TopologyDocumentDisplay'),
    route('map/:layerName?', 'TopologySpatialDisplay', [
      route('location/:locationIds', 'TopologySpatialDisplayWithLocation'),
    ]),
  ]),
]

const nodes: TopologyNode[] = [
  { id: 'inland_id', name: 'Inland' },
  {
    id: 'north_id',
    name: 'North',
    topologyNodes: [{ id: 'north_rivers_id', name: 'Rivers' }],
  },
  {
    id: 'south_id',
    name: 'South',
    topologyNodes: [
      { id: 'south_rivers_id', name: 'Rivers' },
      { id: 'south_south_id', name: 'South' },
    ],
  },
]

const location = (locationId: string, locationName: string) =>
  ({ locationId, locationName }) as Location

describe('usePageName', () => {
  let app: App
  let router: Router
  let page: PageName
  const i18n = createI18n({
    legacy: false,
    locale: 'en',
    messages: { en, de },
  })

  beforeEach(() => {
    const pinia = createPinia()
    setActivePinia(pinia)
    i18n.global.locale.value = 'en'
    router = createRouter({ history: createMemoryHistory(), routes })
    app = createApp({
      setup() {
        page = usePageName()
        return () => null
      },
    })
    app.use(pinia)
    app.use(i18n)
    app.use(router)
    app.mount(document.createElement('div'))
  })

  afterEach(() => app.unmount())

  async function open(path: string) {
    await router.push(path)
    await nextTick()
    return page.name.value
  }

  async function loadNodes() {
    useTopologyNodesStore().nodes = nodes
    await nextTick()
  }

  it('is not known before the first route', () => {
    expect(page.name.value).toBeUndefined()
    expect(page.key.value).toBeUndefined()
  })

  it('has no id while the names of the nodes are loaded', async () => {
    expect(await open('/topology/t/node/inland_id/series')).toBeUndefined()
    expect(page.key.value).toBeUndefined()

    await loadNodes()
    expect(page.name.value).toBe('Inland – Charts')
  })

  it('has the parent only for a node whose name is not unique', async () => {
    await loadNodes()
    expect(await open('/topology/t/node/north_rivers_id/series')).toBe(
      'Rivers, North – Charts',
    )
    expect(await open('/topology/t/node/south_id/south_rivers_id/map')).toBe(
      'Rivers, South – Map',
    )
    expect(await open('/topology/t/node/north_id/map')).toBe('North – Map')
    // The parent has the same name, so it would tell nothing
    expect(await open('/topology/t/node/south_south_id/map')).toBe(
      'South – Map',
    )
  })

  it('has the ancestors that tell nodes with the same name apart', async () => {
    const node = (id: string, name: string, topologyNodes?: TopologyNode[]) =>
      ({ id, name, topologyNodes }) as TopologyNode
    useTopologyNodesStore().nodes = [
      node('north', 'North', [
        node('north_rivers', 'Rivers', [node('q1', 'Q'), node('h1', 'H')]),
        node('north_lakes', 'Lakes', [node('h2', 'H')]),
      ]),
      node('south', 'South', [
        node('south_rivers', 'Rivers', [node('q2', 'Q'), node('h3', 'H')]),
      ]),
    ]
    await nextTick()
    const nameOf = (id: string) => open(`/topology/t/node/${id}/series`)
    // Both are in Rivers
    expect(await nameOf('q1')).toBe('Q, North – Charts')
    expect(await nameOf('q2')).toBe('Q, South – Charts')
    expect(await nameOf('h1')).toBe('H, Rivers, North – Charts')
    expect(await nameOf('h2')).toBe('H, Lakes – Charts')
    expect(await nameOf('h3')).toBe('H, Rivers, South – Charts')
  })

  it('does not hang on an id that is used twice', async () => {
    const child = { id: 'loop', name: 'Loop' }
    useTopologyNodesStore().nodes = [
      { ...child, topologyNodes: [child] },
      { id: 'other', name: 'Loop' },
    ]
    await nextTick()
    expect(await open('/topology/t/node/loop/map')).toBe('Loop – Map')
  })

  it('has the panel of a schematic status display once it is known', async () => {
    expect(await open('/ssd')).toBe('Schematic')
    expect(await open('/ssd/group/inland')).toBe('Schematic')
    // Not announced before that
    expect(page.key.value).toBeUndefined()

    useSsdPanelTitlesStore().setCapabilities({
      displayGroups: [
        {
          displayPanels: [
            { name: 'inland', title: 'Inland levels' },
            { name: 'coast', title: 'Coast levels' },
          ],
        },
      ],
    } as SsdGetCapabilitiesResponse)
    expect(page.name.value).toBe('Inland levels – Schematic')
    const inland = page.key.value
    expect(inland).toBeDefined()
    expect(await open('/ssd/group/coast')).toBe('Coast levels – Schematic')
    expect(page.key.value).not.toBe(inland)
  })

  it('has the name of the view only for a node that is not known', async () => {
    await loadNodes()
    expect(await open('/topology/t/node/gone_id/series')).toBe('Charts')
  })

  it('starts with the location once its name is loaded', async () => {
    await loadNodes()
    const path = '/topology/t/node/inland_id/map/rain/location/buluh_id'
    expect(await open(path)).toBe('Inland – Map')
    const { key } = page
    const keyBefore = key.value

    useLocationNamesStore().addLocationNames([
      location('buluh_id', 'Sungei Buluh'),
    ])
    expect(page.name.value).toBe('Sungei Buluh, Inland – Map')
    expect(await open(`${path},other_id`)).toBe('Sungei Buluh +1, Inland – Map')
    expect(key.value).toBe(keyBefore)
  })

  it('has the view in the language of the user', async () => {
    await loadNodes()
    await open('/topology/t/node/inland_id/series')
    const keyBefore = page.key.value
    i18n.global.locale.value = 'de'
    expect(page.name.value).toBe('Inland – Diagramme')
    expect(page.key.value).toBe(keyBefore)
  })

  it('has another key for another node or view, not for another time', async () => {
    await loadNodes()
    const keyOf = async (path: string) => {
      await open(path)
      return page.key.value
    }
    const charts = await keyOf('/topology/t/node/inland_id/series')
    expect(await keyOf('/topology/t/node/inland_id/series?time=2026')).toBe(
      charts,
    )
    expect(await keyOf('/topology/t/node/inland_id/series/plot')).toBe(charts)
    expect(await keyOf('/topology/t/node/inland_id/map')).not.toBe(charts)
    expect(await keyOf('/topology/t/node/north_id/series')).not.toBe(charts)
    // On the way to its first view
    expect(await keyOf('/topology/t/node/north_id')).toBeUndefined()
  })

  it.each([
    ['/about', 'About'],
    ['/login', 'Sign in'],
    ['/auth/callback', undefined],
    ['/systemmonitor', 'System monitor'],
    ['/map/rain', 'Map'],
    ['/topology/t/node/dashboard', 'Dashboard'],
  ])('names the page %s without a node %s', async (path, name) => {
    expect(await open(path)).toBe(name)
  })

  it('has the title that the config gives a page', async () => {
    const store = useConfigStore()
    store.addComponent({
      id: 'monitor',
      type: 'SystemMonitor',
      title: 'Imports',
    } as WebOcComponent)
    store.addComponent({
      id: 'manual',
      type: 'HtmlDisplay',
      title: 'Manual',
      path: 'manual',
    } as WebOcComponent)
    expect(await open('/systemmonitor')).toBe('Imports')
    expect(await open('/resources/manual')).toBe('Manual')
  })

  it('names the node of the charts without a topology view', async () => {
    expect(await open('/series/node/inland_id')).toBeUndefined()
    await loadNodes()
    expect(page.name.value).toBe('Inland – Charts')
  })
})
