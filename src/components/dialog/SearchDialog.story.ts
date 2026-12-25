import {
  computed,
  defineComponent,
  h,
  onUnmounted,
  provide,
  reactive,
  ref,
  type PropType,
} from 'vue'
import {
  createMemoryHistory,
  createRouter,
  routeLocationKey,
  routerKey,
  type RouteLocationNormalizedLoaded,
} from 'vue-router'
import type { TopologyNode } from '@deltares/fews-pi-requests'
import { createAgent } from '@ui-sdk/vue/agent'
import { useSearchContext } from '@/stores/searchContext'
import { useDensity, type DensitySetting } from '@/services/useDensity'
import SearchDialog from './SearchDialog.vue'

const Empty = defineComponent({ render: () => null })

/**
 * The search dialog with 20,000 locations. With `routes` it also lists a few
 * topology nodes (rows with a title and a route); `density` sets the WebOC
 * density while the story is shown.
 */
export const ManyLocations = defineComponent({
  props: {
    routes: { type: Boolean, default: false },
    density: {
      type: String as PropType<DensitySetting>,
      default: undefined,
    },
  },
  setup(props) {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        {
          path: '/topology/:topologyId?/node/:nodeId*',
          name: 'TopologyDisplay',
          component: Empty,
        },
      ],
    })
    provide(routerKey, router)
    provide(routeLocationKey, router.currentRoute.value)

    if (props.density) {
      const density = useDensity()
      const initialSetting = density.setting.value
      density.setSetting(props.density)
      onUnmounted(() => density.setSetting(initialSetting))
    }

    const searchContext = useSearchContext()
    searchContext.search = ''
    searchContext.setTopologyNodes(
      props.routes
        ? (Array.from({ length: 3 }, (_, index) => ({
            id: `node-${index}`,
            name: `Overview ${index}`,
            url: 'https://example.com',
          })) as TopologyNode[])
        : [],
      undefined,
    )
    searchContext.setLocations(
      Array.from({ length: 20_000 }, (_, index) => ({
        locationId: `station-${index}`,
        locationName: `Station ${index}`,
      })),
    )
    const open = ref(true)

    return () =>
      h(SearchDialog, {
        modelValue: open.value,
        'onUpdate:modelValue': (value: boolean) => (open.value = value),
      })
  },
})

/**
 * The search dialog with a small tree: a route with two child routes and a
 * location with two child locations. It shows the current route below the
 * dialog, and puts an agent bridge on `window.searchAgent`.
 */
export const Tree = defineComponent({
  setup() {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        {
          path: '/topology/:topologyId?/node/:nodeId*',
          name: 'TopologyDisplay',
          component: Empty,
        },
        {
          path: '/map/:layerName?',
          name: 'SpatialDisplay',
          component: Empty,
          children: [
            {
              path: 'location/:locationId',
              name: 'SpatialDisplayWithLocation',
              component: Empty,
            },
          ],
        },
      ],
    })
    provide(routerKey, router)
    provide(routeLocationKey, router.currentRoute.value)

    const searchContext = useSearchContext()
    searchContext.search = ''
    searchContext.setTopologyNodes(
      [
        {
          id: 'rivers',
          name: 'Rivers',
          topologyNodes: [
            { id: 'rhine', name: 'Rhine', url: 'https://example.com' },
            { id: 'meuse', name: 'Meuse', url: 'https://example.com' },
          ],
        },
      ] as TopologyNode[],
      undefined,
    )
    searchContext.setLocations([
      { locationId: 'basin', locationName: 'Basin' },
      {
        locationId: 'gauge-a',
        locationName: 'Gauge A',
        parentLocationId: 'basin',
      },
      {
        locationId: 'gauge-b',
        locationName: 'Gauge B',
        parentLocationId: 'basin',
      },
    ])
    const open = ref(true)
    Object.assign(window, { searchAgent: createAgent() })
    onUnmounted(() => Reflect.deleteProperty(window, 'searchAgent'))

    return () => [
      h(SearchDialog, {
        modelValue: open.value,
        'onUpdate:modelValue': (value: boolean) => (open.value = value),
      }),
      h(
        'output',
        { 'data-testid': 'route' },
        router.currentRoute.value.fullPath,
      ),
    ]
  },
})

/**
 * The search dialog on the reports page of a topology node, with a report
 * selection in the URL. It shows the route that choosing a location leads to.
 */
export const OnReportPage = defineComponent({
  setup() {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        {
          path: '/topology/:topologyId/node/:nodeId/reports',
          name: 'TopologyReports',
          component: Empty,
        },
        {
          path: '/topology/:topologyId/node/:nodeId/map/:layerName?/location/:locationIds',
          name: 'TopologySpatialDisplayWithLocation',
          component: Empty,
        },
      ],
    })
    provide(routerKey, router)
    // Like useRoute, follows the current route
    provide(
      routeLocationKey,
      reactive({
        params: computed(() => router.currentRoute.value.params),
        query: computed(() => router.currentRoute.value.query),
      }) as RouteLocationNormalizedLoaded,
    )

    const searchContext = useSearchContext()
    searchContext.search = ''
    searchContext.setTopologyNodes([], undefined)
    searchContext.setLocations([
      { locationId: 'gauge-a', locationName: 'Gauge A' },
    ])

    const open = ref(false)
    void router
      .push('/topology/main/node/basin/reports?report=Daily&sidePanel=share')
      .then(() => (open.value = true))

    return () => [
      h(SearchDialog, {
        modelValue: open.value,
        'onUpdate:modelValue': (value: boolean) => (open.value = value),
      }),
      h(
        'output',
        { 'data-testid': 'route' },
        router.currentRoute.value.fullPath,
      ),
    ]
  },
})
