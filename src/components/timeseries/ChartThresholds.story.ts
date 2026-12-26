import {
  defineAsyncComponent,
  defineComponent,
  h,
  ref,
  type PropType,
} from 'vue'
import {
  provideHostRefreshContext,
  provideHostWebserviceContext,
} from '@deltares/fews-web-oc-composables'
import type { TimeSeriesDisplaySubplotItem } from '@deltares/fews-pi-requests'
import { frame, frameProps, type FrameProps } from '@/components/ui/storyFrame'
import { actionsResponseToDisplayConfig } from '@/lib/display'
import { getDefaultSettings } from '@/lib/topology/componentSettings'
import { configManager } from '@/services/application-config'
import { useUserSettingsStore } from '@/stores/userSettings'
import { useWarningLevelsStore } from '@/stores/warningLevels'

const TimeSeriesWindowComponent = defineAsyncComponent(
  () => import('./TimeSeriesWindowComponent.vue'),
)
const TimeControlMenu = defineAsyncComponent(
  () => import('@/components/time-control/TimeControlMenu.vue'),
)

const thresholds = [
  { value: 3, label: 'Level one', color: '#ffff00' },
  { value: 4, label: 'Level two', color: '#fa9b17' },
]

/**
 * A display at a location with crossings in the overview of the thresholds,
 * with the period control of the page. The test answers all requests; the
 * period is 28 up to 31 December 2025.
 */
export const Window = defineComponent({
  props: {
    ...frameProps,
    width: { type: String, default: '780px' },
    /** The items of each chart: "forecast" asks the series "forecast" */
    subplots: {
      type: Array as PropType<Partial<TimeSeriesDisplaySubplotItem>[][]>,
      default: () => [[{ request: 'forecast' }, { request: 'observed' }]],
    },
  },
  setup(props) {
    configManager.update({
      VITE_FEWS_WEBSERVICES_URL: `${window.location.origin}/test-fews`,
    })
    provideHostWebserviceContext({
      getBaseUrl: () => configManager.get('VITE_FEWS_WEBSERVICES_URL'),
      getAuthorizationHeaders: () => Promise.resolve(new Headers()),
    })
    const systemTick = ref<Date>()
    provideHostRefreshContext({ systemTick })
    const userSettings = useUserSettingsStore()
    const engine = userSettings.get('charts.engine')
    if (engine?.type === 'oneOfMultiple') {
      userSettings.add({ ...engine, value: 'v5' })
    }
    useWarningLevelsStore().setTopologyNodeId('node')

    const settings = getDefaultSettings().charts
    settings.general.toolBar = 'true'
    settings.verticalProfileChart.enabled = false
    const colors = ['#1565c0', '#2e7d32', '#8e63b5', '#b71c1c']
    const subplots = props.subplots.map((items) => ({
      items: items.map(
        (item, index) =>
          ({
            type: 'line',
            legend: `Series ${item.request}`,
            color: colors[index % colors.length],
            lineStyle: 'solid',
            visibleInLegend: true,
            visibleInPlot: true,
            visibleInTable: true,
            yAxis: { axisPosition: 'left', axisLabel: 'Water level (m)' },
            thresholds,
            ...item,
          }) as TimeSeriesDisplaySubplotItem,
      ),
    }))
    const keys = new Set(
      subplots.flatMap(({ items }) => items.map(({ request }) => request!)),
    )
    const isShown = ref(true)
    const location = ref('north')
    const createConfig = () =>
      actionsResponseToDisplayConfig(
        {
          results: [
            {
              type: 'PI',
              requests: [...keys].map((key) => ({
                key,
                request: `test-fews/rest/fewspiservice/v1/timeseries?series=${key}&locationIds=${location.value}`,
              })),
              config: {
                timeSeriesDisplay: {
                  title: `Station ${location.value}`,
                  plotId: 'story',
                  index: 0,
                  period: {
                    startDate: { date: '2025-12-28', time: '00:00:00' },
                    endDate: { date: '2025-12-31', time: '00:00:00' },
                  },
                  subplots,
                },
              },
            },
          ],
        },
        undefined,
      )[0]
    const displayConfig = ref(createConfig())

    return () =>
      frame(props as FrameProps, () => [
        h('div', { style: { display: 'flex', gap: '8px' } }, [
          h(TimeControlMenu),
          h(
            'button',
            { onClick: () => (systemTick.value = new Date()) },
            'Refresh',
          ),
          h(
            'button',
            {
              onClick: () => {
                location.value = 'south'
                displayConfig.value = createConfig()
              },
            },
            'Other location',
          ),
          h('button', { onClick: () => (isShown.value = false) }, 'Close'),
        ]),
        isShown.value
          ? h('div', { style: { height: '480px', width: props.width } }, [
              h(TimeSeriesWindowComponent, {
                settings,
                displayConfig: displayConfig.value,
                elevationChartDisplayconfig: null,
                informationContent: null,
              }),
            ])
          : h('p', 'Closed'),
      ])
  },
})
