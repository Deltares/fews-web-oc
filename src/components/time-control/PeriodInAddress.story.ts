import { defineComponent, h, ref, shallowRef, type Component } from 'vue'
import { RouterView, useRouter } from 'vue-router'
import {
  provideHostRefreshContext,
  provideHostWebserviceContext,
} from '@deltares/fews-web-oc-composables'
import Alerts from '@/components/general/Alerts.vue'
import type { TimeSettingsViewPeriodPreset } from '@deltares/fews-pi-requests'
import { DisplayType, type DisplayConfig } from '@/lib/display/DisplayConfig'
import { configManager } from '@/services/application-config'
import { useConfigStore } from '@/stores/config'

const viewPeriodPresets: TimeSettingsViewPeriodPreset[] = [
  { label: 'Last week', unit: 'week', start: '-1', end: '0' },
  { label: 'Next 2 days', unit: 'day', start: '0', end: '2' },
]

/**
 * The app at an address: the time control, Share and a display with a table,
 * of which the test answers the requests to /test-fews. All names are made up.
 */
export const InAddress = defineComponent({
  props: {
    address: { type: String, default: '/display' },
    /** The chart in place of the table */
    isChart: Boolean,
  },
  setup(props) {
    configManager.update({
      VITE_FEWS_WEBSERVICES_URL: `${globalThis.location.origin}/test-fews`,
    })
    provideHostWebserviceContext({
      getBaseUrl: () => configManager.get('VITE_FEWS_WEBSERVICES_URL'),
      getAuthorizationHeaders: () => Promise.resolve(new Headers()),
    })
    provideHostRefreshContext({ systemTick: ref<Date>() })
    const configStore = useConfigStore()
    configStore.general = {
      ...configStore.general,
      timeSettings: { viewPeriodPresets },
    }

    const router = useRouter()
    const App = shallowRef<Component>()
    // After the URL of the webservice is set
    void Promise.all([
      import('@/services/usePeriodInAddress'),
      import('@/components/time-control/TimeControlMenu.vue'),
      import('@/components/share/ShareMenu.vue'),
      import('@/components/timeseries/TimeSeriesComponent.vue'),
    ]).then(([{ usePeriodInAddress }, menu, share, timeSeries]) => {
      const config: DisplayConfig = {
        id: 'display',
        nodeId: 'node',
        plotId: 'plot',
        index: 0,
        period: undefined,
        title: 'Display',
        forecastLegend: undefined,
        class: '',
        requests: [
          {
            key: 'level',
            request: 'rest/fewspiservice/v1/timeseries?id=level',
          },
        ],
        subplots: [],
      }
      const Display = defineComponent({
        setup: () => () =>
          h('div', { style: 'height: 200px' }, [
            h(timeSeries.default, {
              config,
              displayType: props.isChart
                ? DisplayType.TimeSeriesChart
                : DisplayType.TimeSeriesTable,
            }),
          ]),
      })
      router.addRoute({
        path: '/:embed(embed)?/:node(display|other)',
        name: 'Display',
        component: Display,
      })
      App.value = defineComponent({
        setup() {
          usePeriodInAddress()
          void router.push(props.address)
          return () => [
            h(menu.default),
            h(RouterView),
            h('div', { style: 'height: 300px' }, [h(share.default)]),
            h(Alerts),
          ]
        },
      })
    })

    return () => [
      App.value && h(App.value),
      h('button', { onClick: () => router.push('/other') }, 'Other node'),
      h('button', { onClick: () => router.back() }, 'Back'),
      h(
        'output',
        { 'data-testid': 'address' },
        router.currentRoute.value.fullPath,
      ),
    ]
  },
})
