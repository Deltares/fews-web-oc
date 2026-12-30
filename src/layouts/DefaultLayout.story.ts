import { storyServiceUrl } from '@/components/sidepanel/thresholdsStoryService'
import {
  provideHostRefreshContext,
  provideHostWebserviceContext,
} from '@deltares/fews-web-oc-composables'
import type { Location, TopologyNode } from '@deltares/fews-pi-requests'
import {
  computed,
  defineAsyncComponent,
  defineComponent,
  h,
  type PropType,
  ref,
  Suspense,
  Teleport,
} from 'vue'
import {
  RouterLink,
  type RouteRecordRaw,
  RouterView,
  useRoute,
  useRouter,
} from 'vue-router'

import DisplayTabs from '@/components/DisplayTabs.vue'
import HtmlDisplay from '@/components/general/HtmlDisplay.vue'
import WindowTitle from '@/components/general/WindowTitle.vue'
import TimeSeriesSplit from '@/components/timeseries/TimeSeriesSplit.vue'
import TopologySidePanel from '@/components/topology/TopologySidePanel.vue'
import { getDefaultSettings } from '@/lib/topology/componentSettings'
import { i18n, setI18nLanguage } from '@/plugins/i18n'
import { useIsEmbedded } from '@/services/useIsEmbedded'
import { createTransformRequestFn } from '@/lib/requests/transformRequest'
import { configManager } from '@/services/application-config'
import { usePageAnnouncement } from '@/services/usePageAnnouncement'
import { usePageMetadata } from '@/services/usePageMetadata'
import { usePageName } from '@/services/usePageName'
import { useTheme, type ThemeName } from '@/services/useTheme'
import { useConfigStore } from '@/stores/config'
import { useLocationNamesStore } from '@/stores/locationNames'
import { useTopologyNodesStore } from '@/stores/topologyNodes'
import { useUserSettingsStore } from '@/stores/userSettings'
import DefaultLayout from './DefaultLayout.vue'

const nodes = [
  {
    id: 'inland',
    name: 'Inland',
    gridDisplaySelection: { plotId: 'rain' },
    displayGroups: [],
    reportDisplay: { reports: [] },
    dashboardPanels: [{ id: 'overview' }],
  },
  {
    id: 'coastal',
    name: 'Coastal',
    gridDisplaySelection: { plotId: 'rain' },
    displayGroups: [],
  },
] as unknown as TopologyNode[]

const button = (text: string) => h('button', { type: 'button' }, text)

const MapView = defineComponent({
  setup: () => () =>
    h('canvas', { tabindex: 0, 'aria-label': 'Map', class: 'tw:size-full' }),
})

const Charts = defineComponent({
  setup: () => () =>
    h('div', { class: 'tw:p-4' }, [
      h(WindowTitle, { class: 'tw:truncate' }, () => 'Water levels'),
      button('Zoom'),
    ]),
})

const TimeSeriesDisplay = defineAsyncComponent(
  () => import('@/components/timeseries/TimeSeriesDisplay.vue'),
)

/** The charts of the node, with what the test answers for it */
const RealCharts = defineComponent({
  setup() {
    const route = useRoute()
    const settings = getDefaultSettings()
    settings.charts.verticalProfileChart.enabled = false
    settings.charts.metaDataPanel.enabled = false
    return () => h(TimeSeriesDisplay, { nodeId: route.params.nodeId, settings })
  },
})

/** Those charts next to a map */
const SplitCharts = defineComponent({
  setup: () => () =>
    h(
      TimeSeriesSplit,
      { open: true, selection: 'weir', isMap: true },
      { default: () => 'The map', 'time-series': () => h(RealCharts) },
    ),
})

// The frame of a report is a document of its own, with its own heading
const Reports = defineComponent({
  setup: () => () =>
    h('iframe', {
      title: 'Bulletin',
      class: 'tw:size-full tw:border-none',
      srcdoc: '<h1>Bulletin</h1><a href="#levels">Levels</a>',
    }),
})

const Dashboard = defineComponent({
  setup: () => () => h('div', { class: 'tw:p-4' }, [button('Enlarge')]),
})

const Manual = defineComponent({
  setup: () => () => h(HtmlDisplay, { url: '/test-manual.html' }),
})

/** As TopologyDisplayView: it fills the bars around the content */
const NodeView = defineComponent({
  setup() {
    const route = useRoute()
    const store = useTopologyNodesStore()
    const nodeId = computed(() => [route.params.nodeId].flat().at(-1) ?? '')
    const node = computed(() => store.getNodeById(nodeId.value))
    return () => [
      h(Teleport, { to: '#web-oc-sidebar-target', defer: true }, [
        ...nodes.map(({ id, name }) =>
          h(
            RouterLink,
            {
              key: id,
              to: { name: route.name ?? undefined, params: { nodeId: id } },
              class: 'tw:p-2',
            },
            () => name,
          ),
        ),
      ]),
      h(Teleport, { to: '#app-bar-content-center', defer: true }, [
        h(DisplayTabs, { nodeId: nodeId.value, title: node.value?.name }),
      ]),
      h(Teleport, { to: '#app-bar-content-end', defer: true }, [
        h(TopologySidePanel, {
          topologyNode: node.value,
          showActiveThresholdCrossingsForFilters: true,
          componentSettingsReady: true,
        }),
      ]),
      h('div', { class: 'tw:size-full' }, [h(RouterView)]),
    ]
  },
})

const Nothing = { render: () => null }

const routes: RouteRecordRaw[] = [
  {
    path: '/topology/:topologyId?/node/:nodeId*',
    name: 'TopologyDisplay',
    component: NodeView,
    children: [
      {
        path: 'map/:layerName?',
        name: 'TopologySpatialDisplay',
        component: MapView,
        children: [
          {
            path: 'location/:locationIds',
            name: 'TopologySpatialDisplayWithLocation',
            component: Nothing,
          },
        ],
      },
      { path: 'series', name: 'TopologyTimeSeries', component: Charts },
      {
        path: 'real-series',
        name: 'TopologyRealTimeSeries',
        component: RealCharts,
      },
      {
        path: 'split-series',
        name: 'TopologySplitTimeSeries',
        component: SplitCharts,
      },
      { path: 'reports', name: 'TopologyReports', component: Reports },
      { path: 'dashboard', name: 'TopologyDashboard', component: Dashboard },
    ],
  },
  { path: '/resources/:path?', name: 'HtmlDisplay', component: Manual },
  // Every tab has a route, also the ones that are not shown
  ...[
    'Default',
    'About',
    'TopologyMicroFrontendDisplay',
    'TopologyDataAnalysisDisplay',
    'TopologyDataDownload',
    'TopologySchematicStatusDisplay',
    'TopologySystemMonitor',
    'TopologyWebDisplay',
    'TopologyDynamicReports',
    'TopologyLogDisplay',
    'TopologyDocumentDisplay',
  ].map((name) => ({ path: `/${name}`, name, component: Nothing })),
]

/** The WebOC around its content, with the names of App.vue */
export const Page = defineComponent({
  props: {
    start: { type: String, default: '/topology/t/node/inland/map/rain' },
    layout: {
      type: String as PropType<'classic' | 'framed'>,
      default: 'framed',
    },
    theme: { type: String as PropType<ThemeName>, default: 'light' },
    /** The names of the nodes arrive when the button is used */
    late: { type: Boolean, default: false },
    /** A FEWS of the test, for the time and the requests of the button */
    fews: { type: String, default: undefined },
    /** How many slow requests the button sends */
    images: { type: Number, default: 8 },
  },
  setup(props) {
    if (props.fews) {
      configManager.update({ VITE_FEWS_WEBSERVICES_URL: props.fews })
    }
    // As the providers send theirs
    const loadImages = () => {
      const transform = createTransformRequestFn()
      for (let i = 0; i < props.images; i++) {
        const request = new Request(`${props.fews}/slow?image=${i}`)
        void transform(request)
          .then(fetch)
          .catch(() => {})
      }
    }
    useTheme().setSetting(props.theme)
    provideHostWebserviceContext({
      getBaseUrl: () => storyServiceUrl,
      getAuthorizationHeaders: () => Promise.resolve(new Headers()),
    })
    provideHostRefreshContext({ systemTick: ref<Date>() })
    const configStore = useConfigStore()
    configStore.setGeneral({
      title: 'Story',
      sidePanel: {
        taskOverview: { enabled: true },
        importStatus: { enabled: true },
        nonCurrentData: { enabled: true },
        runTask: { enabled: true },
      },
    } as typeof configStore.general)
    configStore.components = {}
    configStore.addComponent({
      id: 't',
      type: 'TopologyDisplay',
      title: 'Forecasts',
    } as Parameters<typeof configStore.addComponent>[0])
    configStore.addComponent({
      id: 'manual',
      type: 'HtmlDisplay',
      title: 'Manual',
      path: 'manual',
    } as Parameters<typeof configStore.addComponent>[0])
    const userSettings = useUserSettingsStore()
    const layoutSetting = userSettings.get('ui.layout')
    if (layoutSetting?.type === 'oneOfMultiple') {
      userSettings.add({ ...layoutSetting, value: props.layout })
    }
    useLocationNamesStore().addLocationNames([
      { locationId: 'weir', locationName: 'Weir' } as Location,
    ])
    const topologyNodesStore = useTopologyNodesStore()
    const loadNodes = () => (topologyNodesStore.nodes = nodes)
    topologyNodesStore.nodes = []
    if (!props.late) loadNodes()

    const router = useRouter()
    for (const route of routes) router.addRoute(route)
    void router.replace(props.start)

    const page = usePageName()
    const isEmbedded = useIsEmbedded()
    usePageMetadata(() => configStore.general, {
      pageName: page.name,
      isEmbedded,
    })
    usePageAnnouncement(page, isEmbedded)

    const go = (to: string) => () => void router.push(to)
    return () => [
      h('div', { class: 'tw:h-dvh' }, [
        h(Suspense, null, { default: () => h(DefaultLayout) }),
      ]),
      // Without a place in the page, for the test to use
      h('div', { hidden: true }, [
        h(
          'output',
          { 'data-testid': 'route' },
          router.currentRoute.value.fullPath,
        ),
        h('button', { onClick: loadNodes, 'data-testid': 'load' }),
        h('button', { onClick: loadImages, 'data-testid': 'images' }),
        h('button', {
          onClick: go('/topology/t/node/inland/map/rain?time=2026-12-25'),
          'data-testid': 'time',
        }),
        h('button', {
          onClick: go('/topology/t/node/inland/map/rain/location/weir'),
          'data-testid': 'location',
        }),
        h('button', {
          onClick: go('/resources/manual'),
          'data-testid': 'manual',
        }),
        h('button', {
          onClick: () => void setI18nLanguage(i18n, 'de-DE'),
          'data-testid': 'german',
        }),
      ]),
    ]
  },
})
