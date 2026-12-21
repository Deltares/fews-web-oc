import {
  defineComponent,
  h,
  onUnmounted,
  provide,
  ref,
  type PropType,
} from 'vue'
import {
  createMemoryHistory,
  createRouter,
  routeLocationKey,
  routerKey,
} from 'vue-router'
import type { TopologyNode } from '@deltares/fews-pi-requests'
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
