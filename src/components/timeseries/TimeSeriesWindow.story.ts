import { defineAsyncComponent, defineComponent, h, ref } from 'vue'
import {
  provideHostRefreshContext,
  provideHostWebserviceContext,
} from '@deltares/fews-web-oc-composables'
import type {
  TimeSeriesDisplaySubplot,
  TimeSeriesDisplaySubplotItem,
} from '@deltares/fews-pi-requests'
import type { DisplayConfig } from '@/lib/display/DisplayConfig'
import { actionsResponseToDisplayConfig } from '@/lib/display'
import { provideSidePanelControl } from '@/services/useSidePanelControl'
import { useTaskRunsStore } from '@/stores/taskRuns'
import { useUserSettingsStore } from '@/stores/userSettings'
import { TaskStatus } from '@/lib/taskruns'
import { getDefaultSettings } from '@/lib/topology/componentSettings'
import { configManager } from '@/services/application-config'
import { frame, frameProps, type FrameProps } from '@/components/ui/storyFrame'

const TimeSeriesWindowComponent = defineAsyncComponent(
  () => import('./TimeSeriesWindowComponent.vue'),
)

/** The toolbar with all panels; the information panel needs no webservice */
export const Toolbar = defineComponent({
  props: {
    ...frameProps,
    title: { type: String, default: 'Water level Lobith' },
    width: { type: String, default: '100%' },
    onlyInformation: { type: Boolean, default: false },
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
    const settings = getDefaultSettings().charts
    settings.general.toolBar = 'true'
    settings.general.startPanel = 'metaDataPanel'
    settings.metaDataPanel.enabled = true
    settings.verticalProfileChart.enabled = !props.onlyInformation
    settings.timeSeriesChart.enabled = !props.onlyInformation
    settings.timeSeriesTable.enabled = !props.onlyInformation
    return () => {
      const displayConfig: DisplayConfig = {
        id: 'story',
        title: props.title,
        index: 0,
        nodeId: undefined,
        plotId: 'story',
        forecastLegend: undefined,
        class: '',
        period: undefined,
        requests: [],
        subplots: [],
      }
      return frame(props as FrameProps, () =>
        h('div', { style: { height: '240px', width: props.width } }, [
          h(TimeSeriesWindowComponent, {
            settings,
            displayConfig,
            elevationChartDisplayconfig: null,
            informationContent: '<p>Location information</p>',
          }),
        ]),
      )
    }
  },
})

const HOUR = 3_600_000

function piDate(time: number) {
  const iso = new Date(time).toISOString()
  return { date: iso.slice(0, 10), time: iso.slice(11, 19) }
}

/**
 * A window of a display with a forecast run. The test answers the requests:
 * time series, task runs and workflows. T0 is the whole hour 18 hours ago.
 */
export const RunWindow = defineComponent({
  props: {
    ...frameProps,
    width: { type: String, default: '780px' },
    startPanel: { type: String, default: 'timeSeriesChart' },
    /** Series of runs; without them the window has no run line */
    runs: { type: Boolean, default: true },
    /**
     * The display names the task run of its series, as the web service
     * does. Without, a run is only known from the forecast date of its series.
     */
    taskRuns: { type: Boolean, default: true },
    /** Series of a second run, [2], that have no data */
    secondRun: { type: Boolean, default: false },
    /** The time series requests of the run name its task run */
    pinned: { type: Boolean, default: false },
    /** The task run store already has the run, as the current one */
    storedTaskRun: { type: Boolean, default: false },
    /** A subplot that the v5 chart cannot draw */
    failingChart: { type: Boolean, default: false },
    /** The page has a task overview side panel */
    taskOverview: { type: Boolean, default: false },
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
    const userSettings = useUserSettingsStore()
    const engine = userSettings.get('charts.engine')
    if (engine?.type === 'oneOfMultiple') {
      userSettings.add({ ...engine, value: 'v5' })
    }
    const opened = ref(0)
    if (props.taskOverview) {
      provideSidePanelControl(
        ['taskOverview'],
        () => opened.value++,
        () => {},
      )
    }

    const settings = getDefaultSettings().charts
    settings.general.toolBar = 'true'
    settings.general.startPanel =
      props.startPanel as typeof settings.general.startPanel
    settings.metaDataPanel.enabled = true
    settings.verticalProfileChart.enabled = false

    const t0 = Math.floor(Date.now() / HOUR) * HOUR - 18 * HOUR
    const index = props.runs ? ' [1]' : ''
    const taskRunId = props.runs && props.taskRuns ? 'run-1' : undefined
    if (props.storedTaskRun) {
      useTaskRunsStore().setCurrentTaskRuns([
        {
          taskRunId: 'run-1',
          workflowId: 'coastal',
          fssId: null,
          status: TaskStatus.Approved,
          description: null,
          timeZeroTimestamp: t0,
          dispatchTimestamp: null,
          completionTimestamp: null,
          userId: null,
          isCurrent: true,
          outputStartTimestamp: null,
          outputEndTimestamp: null,
          whatIfScenario: null,
        },
      ])
    }
    const item = (
      request: string,
      legend: string,
      color: string,
      ofRun = false,
    ): TimeSeriesDisplaySubplotItem => ({
      taskRunId: ofRun ? taskRunId : undefined,
      type: 'line',
      legend,
      color,
      lineStyle: 'solid',
      visibleInLegend: true,
      visibleInPlot: true,
      visibleInTable: true,
      yAxis: { axisPosition: 'left', axisLabel: 'Water level (m)' },
      request,
    })
    const subplots: TimeSeriesDisplaySubplot[] = [
      {
        items: [
          item('forecast', `Level${index} Forecast`, '#9467bd', true),
          item('hindcast', `Level${index} Hindcast`, '#4a9fd4', true),
          item('observed', 'Level observed', '#333333'),
        ],
      },
    ]
    // What the backend writes; the window must not show this time
    let forecastLegend = 'Coastal model: [1] 2000-01-01 12:00 GMT Current'
    const requestKeys = ['forecast', 'hindcast', 'observed']
    if (props.secondRun) {
      subplots[0].items.push(item('second', 'Level [2] Forecast', '#d62728'))
      requestKeys.push('second')
      forecastLegend += '\nCoastal model: [2] 2000-01-01 00:00 GMT'
    }
    if (props.failingChart) {
      subplots.unshift({
        items: [
          {
            ...item('observed', 'Status', '#333333'),
            type: 'horizontalColorCode',
            classBreaks: [{ lowerValue: 0, color: '#4a9fd4', label: 'Low' }],
          },
        ],
      })
    }
    const taskRunParameter = props.pinned ? '&taskRunIds=run-1' : ''
    const [displayConfig] = actionsResponseToDisplayConfig(
      {
        results: [
          {
            type: 'PI',
            requests: requestKeys.map((key) => ({
              key,
              request: `test-fews/rest/fewspiservice/v1/timeseries?series=${key}&runs=${props.runs}${key === 'observed' ? '' : taskRunParameter}`,
            })),
            config: {
              timeSeriesDisplay: {
                title: 'Harbour North',
                plotId: 'story',
                index: 0,
                forecastLegend: props.runs ? forecastLegend : undefined,
                period: {
                  startDate: piDate(t0 - 48 * HOUR),
                  endDate: piDate(t0 + 48 * HOUR),
                },
                subplots,
              },
            },
          },
        ],
        taskRunIds: taskRunId ? [taskRunId] : undefined,
      },
      undefined,
    )

    return () =>
      frame(props as FrameProps, () => [
        h('div', { style: { height: '552px', width: props.width } }, [
          h(TimeSeriesWindowComponent, {
            settings,
            displayConfig,
            elevationChartDisplayconfig: null,
            informationContent: '<p>Location information</p>',
          }),
        ]),
        h('output', { 'data-testid': 'opened' }, String(opened.value)),
      ])
  },
})
