import {
  defineAsyncComponent,
  defineComponent,
  h,
  ref,
  type Component,
  type ComponentPublicInstance,
} from 'vue'
import { RouterView, useRouter } from 'vue-router'
import {
  provideHostRefreshContext,
  provideHostWebserviceContext,
} from '@deltares/fews-web-oc-composables'
import { configManager } from '@/services/application-config'

// The stores it imports read the configuration, which the story sets first
const TimeSeriesComponent = defineAsyncComponent(
  () => import('./TimeSeriesComponent.vue'),
)

interface Instance {
  setupState?: { isEditing?: boolean }
  subTree?: { component?: Instance }
}

/**
 * A page with a chart in a panel that is hidden, like the panels of a
 * dashboard behind the one that is enlarged. "Edit" is an edit in the table
 * of the chart that is not saved yet.
 */
export const HiddenOnPage = defineComponent({
  setup() {
    configManager.update({
      VITE_FEWS_WEBSERVICES_URL: `${window.location.origin}/test-fews`,
    })
    provideHostWebserviceContext({
      getBaseUrl: () => configManager.get('VITE_FEWS_WEBSERVICES_URL'),
      getAuthorizationHeaders: () => Promise.resolve(new Headers()),
    })
    provideHostRefreshContext({ systemTick: ref<Date>() })
    const isHidden = ref(false)
    const chart = ref<ComponentPublicInstance>()
    const router = useRouter()
    // A plain function would be a lazy loaded page for the router
    const Page = defineComponent({
      setup: () => () =>
        h(
          'div',
          {
            'data-testid': 'panel',
            inert: isHidden.value,
            style: {
              height: '300px',
              visibility: isHidden.value ? 'hidden' : 'visible',
            },
          },
          h(TimeSeriesComponent as Component, {
            ref: (instance: unknown) => {
              chart.value = (instance as ComponentPublicInstance) ?? undefined
            },
          }),
        ),
    })
    const Other = defineComponent({ setup: () => () => h('p', 'Other page') })
    router.addRoute({ path: '/chart', component: Page })
    router.addRoute({ path: '/other', component: Other })
    void router.push('/chart')

    // What the table of the chart reports while a value is being edited
    const edit = () => {
      // The chart itself, inside the component that loads it
      const loader = chart.value?.$ as unknown as Instance | undefined
      const state = loader?.subTree?.component?.setupState ?? loader?.setupState
      if (state) state.isEditing = true
    }
    return () => [
      h('button', { onClick: edit }, 'Edit'),
      h('button', { onClick: () => (isHidden.value = true) }, 'Hide panel'),
      h('button', { onClick: () => router.push('/other') }, 'Go away'),
      h(RouterView),
    ]
  },
})

/** The vertical profile of a display, at the selected time */
export const Profile = defineComponent({
  setup() {
    configManager.update({
      VITE_FEWS_WEBSERVICES_URL: `${window.location.origin}/test-fews`,
    })
    provideHostWebserviceContext({
      getBaseUrl: () => configManager.get('VITE_FEWS_WEBSERVICES_URL'),
      getAuthorizationHeaders: () => Promise.resolve(new Headers()),
    })
    provideHostRefreshContext({ systemTick: ref<Date>() })
    const profile = {
      id: 'profile',
      title: '',
      xAxis: [{ kind: 'value' as const }],
      yAxis: [{ kind: 'value' as const, label: 'Depth (m)' }],
      series: [
        {
          id: 'profile',
          name: 'Temperature at Example Lake',
          type: 'line' as const,
          dataResources: ['profile'],
          options: {
            x: { key: 'x' as const, axisIndex: 0 },
            y: { key: 'y' as const, axisIndex: 0 },
          },
          unit: 'degC',
          style: { stroke: '#1565c0' },
          visibleInLegend: true,
          visibleInPlot: true,
          visibleInTable: false,
        },
      ],
    }
    return () =>
      h('div', { style: { height: '500px', width: '780px' } }, [
        h(TimeSeriesComponent as Component, {
          displayType: 'elevationChart',
          currentTime: new Date('2026-12-24T01:00:00Z'),
          elevationChartConfig: {
            id: 'display',
            title: 'Temperature profile',
            requests: [{ key: 'profile', request: 'timeseries?id=profile' }],
            subplots: [profile],
          },
        }),
      ])
  },
})
