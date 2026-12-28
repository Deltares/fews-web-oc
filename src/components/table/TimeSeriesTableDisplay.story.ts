import {
  defineComponent,
  h,
  ref,
  shallowRef,
  type Component,
  type PropType,
} from 'vue'
import { RouterView, useRouter } from 'vue-router'
import { until } from '@vueuse/core'
import type { TimeSeriesDisplaySubplot } from '@deltares/fews-pi-requests'
import {
  provideHostRefreshContext,
  provideHostWebserviceContext,
} from '@deltares/fews-web-oc-composables'
import { configManager } from '@/services/application-config'
import { systemTimeAuthority } from '@/services/system-time'
import { timeSeriesDisplayToChartConfig } from '@/lib/charts/timeSeriesDisplayToChartConfig'
import { convertJsDateToFewsPiDateTime } from '@/lib/date'
import { DisplayType, type DisplayConfig } from '@/lib/display/DisplayConfig'

// The table as a display has it: made from the configuration of a display,
// filled with what the web service answers. All names are made up.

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
 * tab, `Select time` selects a time as a click in the chart does and
 * `Refresh` loads the data again as the clock of the app does. `One more
 * series` changes the display to one with the series `level-east` added.
 * With `movingHours` the period is that many hours until now, the rows can be
 * edited, and `Minutes later` is the next synchronisation with FEWS, of which
 * the time is then two minutes later. A side in `openSides` is not in that
 * period, so it is the one of `displayPeriod`, which `Other display period`
 * makes an hour earlier. `Select period` selects the same period again.
 */
export const FromDisplay = defineComponent({
  props: {
    /** ISO time that `Select time` selects */
    selectTime: { type: String, default: '' },
    width: { type: String, default: '700px' },
    movingHours: { type: Number, default: 0 },
    openSides: { type: Array as PropType<string[]>, default: () => [] },
    /** ISO times of the period of the display */
    displayPeriod: { type: Array as PropType<string[]>, default: () => [] },
  },
  setup(props) {
    configManager.update({
      VITE_FEWS_WEBSERVICES_URL: `${window.location.origin}/test-fews`,
    })
    provideHostWebserviceContext({
      getBaseUrl: () => configManager.get('VITE_FEWS_WEBSERVICES_URL'),
      getAuthorizationHeaders: () => Promise.resolve(new Headers()),
    })
    // What tells the displays of the app to load their data again
    const systemTick = ref<Date>()
    provideHostRefreshContext({ systemTick })

    const createSubplot = (
      series: typeof displaySeries,
    ): TimeSeriesDisplaySubplot => ({
      items: series.map(({ key, legend }) => ({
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
    })
    const getDisplayPeriod = (hours: number) => {
      const [startDate, endDate] = props.displayPeriod.map((time) =>
        convertJsDateToFewsPiDateTime(
          new Date(Date.parse(time) + hours * 3_600_000),
        ),
      )
      return startDate && endDate ? { startDate, endDate } : undefined
    }
    const createDisplay = (series: typeof displaySeries): DisplayConfig => ({
      id: 'display',
      nodeId: 'node',
      plotId: 'plot',
      index: 0,
      title: 'Display',
      forecastLegend: undefined,
      class: '',
      requests: series.map(({ key }) => ({
        key,
        request: `rest/fewspiservice/v1/timeseries?series=${key}`,
        ...(props.movingHours > 0 ? { editRequest: `edit?series=${key}` } : {}),
      })),
      period: getDisplayPeriod(0),
      subplots: [timeSeriesDisplayToChartConfig(createSubplot(series))],
    })
    const display = createDisplay(displaySeries)
    // The stores the display imports read the configuration that is set
    // above, so it is loaded here. As in the app, the display is there
    // before its configuration is.
    const TimeSeriesComponent = shallowRef<Component>()
    const config = ref<DisplayConfig>()
    void import('@/components/timeseries/TimeSeriesComponent.vue').then(
      async (module) => {
        if (props.movingHours > 0) await startMovingPeriod()
        TimeSeriesComponent.value = module.default
      },
    )
    const synchronise = ref<() => void>()
    const selectAgain = ref<() => void>()
    async function startMovingPeriod() {
      const { useSystemTimeStore } = await import('@/stores/systemTime')
      const store = useSystemTimeStore()
      await until(() => store.hasServerTime).toBe(true)
      const interval = {
        start: props.openSides.includes('start')
          ? undefined
          : { hours: -props.movingHours },
        end: props.openSides.includes('end') ? undefined : { hours: 0 },
      }
      store.selectPeriod({ interval })
      selectAgain.value = () => store.selectPeriod({ interval })
      synchronise.value = () => {
        const next = new Date(store.systemTime.getTime() + 2 * 60_000)
        systemTimeAuthority.setFallbackRunningNow(next)
        store.systemTime = next
        store.lastSyncAttemptAt = new Date()
        systemTick.value = new Date()
      }
    }
    const onMounted = () => setTimeout(() => (config.value = display))
    const tab = ref(DisplayType.TimeSeriesTable)
    const currentTime = ref<Date>()

    // A plain function would be a lazy loaded page for the router
    const Page = defineComponent({
      setup: () => () =>
        h(
          'div',
          { style: { height: '420px', width: props.width } },
          TimeSeriesComponent.value
            ? h(TimeSeriesComponent.value, {
                onVnodeMounted: onMounted,
                config: config.value,
                displayType: tab.value,
                'onUpdate:displayType': (value: DisplayType) =>
                  (tab.value = value),
                currentTime: currentTime.value,
              })
            : undefined,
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
      button('refresh', 'Refresh', () => (systemTick.value = new Date())),
      synchronise.value &&
        button('minutes', 'Minutes later', synchronise.value),
      selectAgain.value &&
        button('select-period', 'Select period', selectAgain.value),
      props.displayPeriod.length > 0 &&
        button(
          'other-period',
          'Other display period',
          () => (config.value = { ...display, period: getDisplayPeriod(-1) }),
        ),
      button(
        'more-series',
        'One more series',
        () =>
          (config.value = createDisplay([
            ...displaySeries,
            { key: 'level-east', legend: 'Level East' },
          ])),
      ),
      h(RouterView),
    ]
  },
})
