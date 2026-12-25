import {
  defineAsyncComponent,
  defineComponent,
  h,
  ref,
  type Component,
} from 'vue'
import { RouterView, useRouter } from 'vue-router'
import type { TimeSeriesDisplaySubplot } from '@deltares/fews-pi-requests'
import {
  provideHostRefreshContext,
  provideHostWebserviceContext,
} from '@deltares/fews-web-oc-composables'
import { configManager } from '@/services/application-config'
import { timeSeriesDisplayToChartConfig } from '@/lib/charts/timeSeriesDisplayToChartConfig'
import { DisplayType, type DisplayConfig } from '@/lib/display/DisplayConfig'

// The table as a display has it: made from the configuration of a display,
// filled with what the web service answers. All names are made up.

// The stores it imports read the configuration, which the story sets first
const TimeSeriesComponent = defineAsyncComponent(
  () => import('@/components/timeseries/TimeSeriesComponent.vue'),
)

/** The series of the display: its legend text and the key of its request */
export const displaySeries = [
  { key: 'level-north', legend: 'Level North' },
  { key: 'level-south', legend: 'Level South' },
  { key: 'rainfall', legend: 'Rainfall' },
  { key: 'index', legend: 'Index' },
]

/**
 * A display with a chart and a table, on the tab of the table. The test
 * answers the requests for the time series; `Chart` and `Table` switch the
 * tab, `Select time` selects a time as a click in the chart does.
 */
export const FromDisplay = defineComponent({
  props: {
    /** ISO time that `Select time` selects */
    selectTime: { type: String, default: '' },
  },
  setup(props) {
    configManager.update({
      VITE_FEWS_WEBSERVICES_URL: `${window.location.origin}/test-fews`,
    })
    provideHostWebserviceContext({
      getBaseUrl: () => configManager.get('VITE_FEWS_WEBSERVICES_URL'),
      getAuthorizationHeaders: () => Promise.resolve(new Headers()),
    })
    provideHostRefreshContext({ systemTick: ref<Date>() })

    const subplot: TimeSeriesDisplaySubplot = {
      items: displaySeries.map(({ key, legend }) => ({
        request: key,
        legend,
        type: 'line',
        lineStyle: 'solid',
        color: '#336699',
        visibleInLegend: true,
        visibleInPlot: true,
        visibleInTable: true,
        yAxis: { axisPosition: 'left', axisLabel: '' },
      })),
    }
    const display: DisplayConfig = {
      id: 'display',
      nodeId: 'node',
      plotId: 'plot',
      index: 0,
      title: 'Display',
      forecastLegend: undefined,
      class: '',
      requests: displaySeries.map(({ key }) => ({
        key,
        request: `rest/fewspiservice/v1/timeseries?series=${key}`,
      })),
      period: undefined,
      subplots: [timeSeriesDisplayToChartConfig(subplot)],
    }
    // As in the app: the display is there before its configuration is
    const config = ref<DisplayConfig>()
    let isLoaded = false
    const onLoaded = (instance: unknown) => {
      if (!instance || isLoaded) return
      isLoaded = true
      setTimeout(() => (config.value = display))
    }
    const tab = ref(DisplayType.TimeSeriesTable)
    const currentTime = ref<Date>()

    // A plain function would be a lazy loaded page for the router
    const Page = defineComponent({
      setup: () => () =>
        h(
          'div',
          { style: { height: '420px', width: '700px' } },
          h(TimeSeriesComponent as Component, {
            ref: onLoaded,
            config: config.value,
            displayType: tab.value,
            'onUpdate:displayType': (value: DisplayType) => (tab.value = value),
            currentTime: currentTime.value,
          }),
        ),
    })
    const router = useRouter()
    router.addRoute({ path: '/display', component: Page })
    void router.push('/display')

    const button = (id: string, text: string, onClick: () => void) =>
      h('button', { type: 'button', 'data-testid': id, onClick }, text)
    return () => [
      button('chart', 'Chart', () => (tab.value = DisplayType.TimeSeriesChart)),
      button('table', 'Table', () => (tab.value = DisplayType.TimeSeriesTable)),
      button(
        'select-time',
        'Select time',
        () => (currentTime.value = new Date(props.selectTime)),
      ),
      h(RouterView),
    ]
  },
})
