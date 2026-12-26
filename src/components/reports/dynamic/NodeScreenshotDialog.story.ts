import 'maplibre-gl/dist/maplibre-gl.css'
import '@/assets/maplibre-override.css'
import '@/styles/layout-framed.css'
import { setWorkerUrl } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import {
  computed,
  defineAsyncComponent,
  defineComponent,
  h,
  onMounted,
  onUnmounted,
  ref,
  Suspense,
} from 'vue'
import {
  provideHostRefreshContext,
  provideHostWebserviceContext,
} from '@deltares/fews-web-oc-composables'
import type { TopologyNode, WebOCDashboard } from '@deltares/fews-pi-requests'
import UiCard from '@/components/ui/card/UiCard.vue'
import DateTimeSlider from '@/components/general/DateTimeSlider.vue'
import { configManager } from '@/services/application-config'
import { provideSelectedDate } from '@/services/useSelectedDate'
import {
  provideDashboardMap,
  useRegisterDashboardMap,
} from '@/services/useDashboardMap'
import { useTheme } from '@/services/useTheme'
import { useDensity, type DensitySetting } from '@/services/useDensity'
import { getDefaultSettings } from '@/lib/topology/componentSettings'
import { useTopologyNodesStore } from '@/stores/topologyNodes'
import { useBaseMapsStore } from '@/stores/baseMaps'
import { useColourScalesStore } from '@/stores/colourScales'
import { useSearchContext } from '@/stores/searchContext'
import { setDisplayTimeZone, SYSTEM_TIME_ZONE } from '@/lib/date/timeZone'

setWorkerUrl(workerUrl)

const DynamicReportWorkspace = defineAsyncComponent(
  () => import('@/components/reports/DynamicReportWorkspace.vue'),
)

const topology: TopologyNode[] = [
  {
    id: 'atmosphere',
    name: 'Atmosphere',
    topologyNodes: [
      {
        id: 'regional-wind',
        name: 'Wind speed',
        gridDisplaySelection: { plotId: 'wind_hourly' },
      },
      {
        id: 'surface-drift',
        name: 'Surface drift',
        gridDisplaySelection: { plotId: 'drift' },
      },
      {
        id: 'old-survey',
        name: 'Old survey',
        gridDisplaySelection: { plotId: 'survey' },
      },
    ],
  },
  {
    id: 'estuary',
    name: 'Estuary',
    topologyNodes: [
      {
        id: 'estuary-currents',
        name: 'Tidal currents',
        gridDisplaySelection: { plotId: 'currents_3d' },
      },
      {
        id: 'estuary-report',
        name: 'Forecast report',
        dynamicReportDisplay: { id: 'estuary_report' },
      },
    ],
  },
  {
    id: 'north-basin',
    name: 'North Basin',
    topologyNodes: [
      {
        id: 'north-level',
        name: 'Water level',
        gridDisplaySelection: { plotId: 'north_level' },
      },
    ],
  },
  {
    id: 'south-basin',
    name: 'South Basin',
    topologyNodes: [
      {
        id: 'south-level',
        name: 'Water level',
        gridDisplaySelection: { plotId: 'south_level' },
        filterIds: ['gauges'],
      },
    ],
  },
]

const dashboardConfig: WebOCDashboard = {
  id: 'estuary-dashboard',
  cssTemplate: 'dashboard.css',
  groups: [],
}

/** Stands for the map panel of the dashboard */
const DashboardMapPanel = defineComponent({
  setup() {
    useRegisterDashboardMap('estuary-currents')
    return () => null
  },
})

/** What the map of the page tells the search and the tasks */
const PageContext = defineAsyncComponent(async () => {
  // This store needs the configuration of the story when it is imported
  const { useWorkflowsStore } = await import('@/stores/workflows')
  return defineComponent({
    setup() {
      const searchContext = useSearchContext()
      searchContext.setLocations([
        { locationId: 'harbour-1', locationName: 'Harbour Entrance' },
      ])
      const workflowsStore = useWorkflowsStore()
      workflowsStore.startTime = '2026-12-24T00:00:00Z'
      workflowsStore.endTime = '2026-12-26T00:00:00Z'
      return () =>
        h(
          'output',
          { 'data-testid': 'page-context' },
          [
            ...searchContext.items.map((item) => item.label),
            workflowsStore.startTime,
            workflowsStore.endTime,
          ].join(),
        )
    },
  })
})

const dashboardDates = [20, 30, 40, 50].map(
  (minutes) => new Date(Date.UTC(2026, 11, 25, 2, minutes)),
)

function createReportHtml(time: string) {
  return `<html><head><title>Estuary bulletin</title></head><body>
    <h3>Estuary bulletin <span id="report-time">${time}</span></h3>
    <p id="comment">Forecaster summary for harbour operations.</p>
  </body></html>`
}

export const ScreenshotWorkspace = defineComponent({
  props: {
    theme: { type: String, default: 'light' },
    density: { type: String, default: 'compact' },
    dashboard: { type: Boolean, default: true },
    initialNodeId: { type: String, default: 'estuary-report' },
    timeZone: { type: String, default: 'Europe/Berlin' },
  },
  setup(props) {
    const baseUrl = `${window.location.origin}/test-fews`
    configManager.update({ VITE_FEWS_WEBSERVICES_URL: baseUrl })
    provideHostWebserviceContext({
      getBaseUrl: () => baseUrl,
      getAuthorizationHeaders: () => Promise.resolve(new Headers()),
    })
    provideHostRefreshContext({ systemTick: ref<Date>() })
    setDisplayTimeZone(props.timeZone)

    const theme = useTheme()
    const previousTheme = theme.setting.value
    theme.setSetting(props.theme)

    const density = useDensity()
    const previousDensity = density.setting.value
    density.setSetting(props.density as DensitySetting)

    const topologyStore = useTopologyNodesStore()
    topologyStore.nodes = topology

    const baseMapsStore = useBaseMapsStore()
    baseMapsStore.baseMaps = [
      {
        id: 'light',
        name: 'Light',
        icon: 'mdi-map',
        style: `${baseUrl}/basemap.json`,
      },
      {
        id: 'dark',
        name: 'Dark',
        icon: 'mdi-map',
        style: `${baseUrl}/basemap.json`,
      },
    ]

    const appColourStore = useColourScalesStore()
    const currentsStyle = { name: 'currents_speed', title: 'Current speed' }
    onMounted(() => {
      void appColourStore.addScale(currentsStyle, 'currents_3d', true, [
        currentsStyle,
      ])
    })

    onUnmounted(() => {
      theme.setSetting(previousTheme)
      density.setSetting(previousDensity)
      setDisplayTimeZone(SYSTEM_TIME_ZONE)
      appColourStore.clearScales()
    })

    const selectedDate = ref<Date>(dashboardDates[1])
    if (props.dashboard) {
      provideSelectedDate(selectedDate)
      provideDashboardMap(dashboardConfig)
    }

    const reportIsoTime = computed(() => selectedDate.value.toISOString())
    const settings = getDefaultSettings()

    const appRangeText = computed(() => {
      const scale = appColourStore.scales['currents_3d|currents_speed']
      return scale ? `${scale.range.min},${scale.range.max}` : 'loading'
    })

    return () =>
      h(Suspense, null, () =>
        h(
          'div',
          {
            style: 'background: var(--ui-background); padding: 8px',
          },
          [
            props.dashboard ? h(DashboardMapPanel) : null,
            h('div', { class: 'tw:flex tw:items-center tw:gap-3 tw:mb-2' }, [
              h(
                'button',
                {
                  type: 'button',
                  onClick: () => {
                    const index = dashboardDates.indexOf(selectedDate.value)
                    selectedDate.value =
                      dashboardDates[
                        Math.min(index + 1, dashboardDates.length - 1)
                      ]
                  },
                },
                'Advance dashboard time',
              ),
              h(
                'output',
                { 'data-testid': 'dashboard-time' },
                selectedDate.value.toISOString(),
              ),
              h(
                'output',
                { 'data-testid': 'app-colour-range' },
                appRangeText.value,
              ),
              h(PageContext),
            ]),
            h(
              UiCard,
              {
                class: 'tw:flex tw:flex-col',
                variant: 'outlined',
                style: 'width: 960px; height: 340px',
              },
              () =>
                h(DynamicReportWorkspace, {
                  html: createReportHtml(reportIsoTime.value),
                  displayId: 'estuary_report',
                  locationId: 'harbour-1',
                  locationName: 'Harbour Entrance',
                  time: reportIsoTime.value,
                  initialNodeId: props.initialNodeId,
                  settings,
                  canEdit: true,
                  showExport: true,
                }),
            ),
            h(DateTimeSlider, {
              dates: dashboardDates,
              selectedDate: selectedDate.value,
              doFollowNow: false,
              'onUpdate:selectedDate': (date: Date) => {
                selectedDate.value = date
              },
            }),
          ],
        ),
      )
  },
})
