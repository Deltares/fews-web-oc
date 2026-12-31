<template>
  <div
    ref="root"
    data-name="time-series-component"
    class="tw:flex tw:h-full tw:min-h-0 tw:w-full tw:min-w-0 tw:flex-col"
  >
    <!-- In a low window it moves to the toolbar when it fits there -->
    <div ref="runLineHome" class="tw:contents">
      <div ref="runLinePart" class="tw:contents">
        <RunLine
          v-if="showRunLine && isRunLineTab"
          :runs="runs"
          :missing-picks="missingPicks"
          :several-runs="severalRuns"
          :now="now"
          :newer-run="newerRun"
          :previous-run="previousRunSwitch"
          :comparison="comparisonSwitch"
          @open-task-overview="openTaskOverview"
          @toggle-previous-run="togglePreviousRun"
          @toggle-comparison="toggleComparison"
        />
      </div>
    </div>
    <OverviewPeakLine
      v-if="tab === DisplayType.TimeSeriesChart"
      :messages="peakMessages"
      :stale-since="overviewStaleSince"
      :extension="periodExtension"
      :get-edge-day="getEdgeDay"
      @extend="extendPeriod"
      @restore="restorePeriod"
    />
    <UiWindow v-model="tab" class="tw:w-full tw:flex-1" keep-mounted>
      <UiWindowItem
        v-if="settings.timeSeriesChart.enabled"
        ref="chartsWindow"
        :value="DisplayType.TimeSeriesChart"
        class="tw:@container tw:flex tw:flex-col tw:h-full tw:overflow-y-auto"
        :class="{
          'chart-stops': isLow && !panel && hasStops,
          'charts-in-column':
            !isLow && panel?.inColumn.value && shownSubplots.length > 1,
        }"
        :style="{ '--column-chart-height': `${COLUMN_CHART_PX}px` }"
        @touchstart.passive="hasStops = true"
        @wheel.passive="hasStops = false"
      >
        <output
          v-if="store.isAwaitingPeriod"
          data-testid="period-loading"
          class="tw:flex tw:flex-1 tw:items-center tw:justify-center tw:gap-2 tw:text-(--ui-muted)"
        >
          <UiProgressCircular indeterminate />
          {{ $t('common.loading') }}
        </output>
        <KeepAlive v-else>
          <TimeSeriesChart
            v-for="subplot in subplots"
            v-model:domain="visibleDomain"
            :key="subplot.id"
            v-show="
              maximizedChartSubplotId === null ||
              maximizedChartSubplotId === subplot.id
            "
            :config="styledCharts.get(subplot.id) ?? subplot"
            :series="chartSeries"
            :highlightTime="selectedDate"
            :group="chartGroup"
            :settings="settings.timeSeriesChart"
            :forecastLegend="forecastLegend"
            :run-marks="runMarks"
            :maximized="maximizedChartSubplotId === subplot.id"
            :can-maximize="subplots.length > 1"
            :load-status="chartLoadStatus"
            :state-title="getStateTitle(subplot)"
            :can-show-table="canShowTable(subplot)"
            @toggle-maximize="toggleMaximizeSubplot('chart', subplot.id)"
            @height-around-plot="heightsAroundPlot.set(subplot.id, $event)"
            @show-table="tab = DisplayType.TimeSeriesTable"
            image-actions
            :image-title="getChartImageTitle(subplot, subplots, config.title)"
            :image-runs="runs"
          >
            <template #brush="{ margin: chartMargin }">
              <TimeSeriesChartBrush
                v-if="showBrush"
                :domain="visibleDomain ?? fullDomain"
                @update:domain="visibleDomain = $event"
                :fullDomain="fullBrushDomain"
                :config="styledCharts.get(subplot.id) ?? subplot"
                :series="brushChartSeries"
                :settings="settings.timeSeriesChart"
                :mainChartMargin="chartMargin"
                :group="chartGroup"
                :forecastLegend="forecastLegend"
              />
            </template>
          </TimeSeriesChart>
        </KeepAlive>
      </UiWindowItem>
      <UiWindowItem
        v-if="settings.verticalProfileChart.enabled"
        :value="DisplayType.ElevationChart"
        class="tw:flex tw:flex-row tw:h-full tw:overflow-x-auto"
      >
        <output
          v-if="store.isAwaitingPeriod"
          data-testid="period-loading"
          class="tw:flex tw:flex-1 tw:items-center tw:justify-center tw:gap-2 tw:text-(--ui-muted)"
        >
          <UiProgressCircular indeterminate />
          {{ $t('common.loading') }}
        </output>
        <KeepAlive v-else>
          <TimeSeriesChart
            v-for="subplot in elevationChartSubplots"
            v-show="
              maximizedElevationSubplotId === null ||
              maximizedElevationSubplotId === subplot.id
            "
            verticalProfile
            :config="subplot"
            :series="elevationChartSeries"
            :key="subplot.id"
            :style="{ minWidth: `${getElevationChartMinWidth(subplot.id)}%` }"
            :group="chartGroup"
            :settings="settings.verticalProfileChart"
            :maximized="maximizedElevationSubplotId === subplot.id"
            :can-maximize="elevationChartSubplots.length > 1"
            @toggle-maximize="toggleMaximizeSubplot('elevation', subplot.id)"
            image-actions
            :image-title="
              getChartImageTitle(
                subplot,
                elevationChartSubplots,
                elevationChartConfig.title,
              )
            "
          >
          </TimeSeriesChart>
        </KeepAlive>
      </UiWindowItem>
      <UiWindowItem
        v-if="settings.timeSeriesTable.enabled"
        :value="DisplayType.TimeSeriesTable"
        class="tw:flex tw:flex-col tw:h-full tw:overflow-y-hidden"
      >
        <TimeSeriesTable
          :config="ensembleTableConfig"
          :series="tableSeries"
          :key="tableConfig.title"
          :settings="settings.timeSeriesTable"
          :selected-date="selectedDate"
          :runs="runs"
          :page-update="tablePageUpdate"
          :is-loading="isLoadingTableSeries"
          :is-loading-more="isLoadingMoreTableSeries"
          :can-load-more="canLoadMoreTableSeries"
          :save-changes="onDataChange"
          class="single"
          @change="refreshTableTimeSeries()"
          @update:isEditing="isEditing = $event"
          @load-more-data="loadMoreTableSeries"
        >
        </TimeSeriesTable>
      </UiWindowItem>
      <UiWindowItem
        v-if="settings.metaDataPanel.enabled"
        :value="DisplayType.Information"
        class="tw:h-full"
      >
        <div
          v-html="informationContent"
          v-restore-styles
          v-below-page-heading
          class="tw:p-4 tw:h-full tw:w-full"
        />
      </UiWindowItem>
      <UiWindowItem
        v-if="settings.dynamicReportDisplay.enabled"
        :value="DisplayType.DynamicReport"
        class="tw:h-full"
      >
        <DynamicReportPanel
          v-if="dynamicReport"
          :config="dynamicReport"
          :selectedDate="selectedDate"
          :settings="reportSettings"
          :initial-node-id="reportNodeId"
          :download-report="downloadReport"
          :export-mode="reportExportMode"
          :toolbar-target="reportToolbarTarget"
          @close-export="emit('close-report-export')"
        />
      </UiWindowItem>
    </UiWindow>
    <RunComparisonNote
      v-if="comparisonState"
      ref="comparisonNote"
      :choice="comparisonChoice"
      :state="comparisonState"
      :choices="comparisonChoices"
      :has-ensembles="hasComparedEnsembles"
      @update:choice="chooseComparedSeries"
    />
    <RunComparisonNote
      v-if="previousRunState"
      ref="previousRunNote"
      v-model:choice="previousRunChoice"
      :state="previousRunState"
      :choices="previousRunChoices"
      @retry="retryPreviousRun"
    />
  </div>
  <!-- In the page and not in its place: the chart can be in a dashboard
       panel that is hidden behind an enlarged one, where the question could
       not be seen or answered while it blocks the rest -->
  <Teleport to="body">
    <UiDialog
      v-model:open="confirmationDialog"
      persistent
      :closable="false"
      :max-width="500"
      :title="t('timeSeries.unsavedChanges')"
      :description="t('timeSeries.unsavedChangesQuestion')"
    >
      <template #actions>
        <UiButton variant="text" @click="onConfirmationCancel">{{
          t('common.cancel')
        }}</UiButton>
        <UiButton
          class="tw:bg-error! tw:text-on-error!"
          @click="onConfirmationLeave"
          >{{ t('common.leave') }}</UiButton
        >
      </template>
    </UiDialog>
  </Teleport>
</template>

<script setup lang="ts">
import UiDialog from '@/components/ui/dialog/UiDialog.vue'
import UiButton from '@/components/ui/button/UiButton.vue'
import { UiWindow, UiWindowItem } from '@/components/ui/tabs'
import UiProgressCircular from '@/components/ui/progress/UiProgressCircular.vue'
import {
  computed,
  onUnmounted,
  ref,
  shallowReactive,
  useTemplateRef,
  watch,
  type ComponentPublicInstance,
} from 'vue'
import { useI18n } from 'vue-i18n'
import TimeSeriesChart from '../charts/TimeSeriesChartSwitch.vue'
import { getChartImageTitle } from '@/lib/charts/v5/plotImage'
import TimeSeriesChartBrush from '../charts/TimeSeriesChartBrushSwitch.vue'
import TimeSeriesTable from '../table/TimeSeriesTable.vue'
import DynamicReportPanel from './DynamicReportPanel.vue'
import OverviewPeakLine from './OverviewPeakLine.vue'
import RunComparisonNote from './RunComparisonNote.vue'
import RunLine from './RunLine.vue'
import { useOverviewPeaks } from '@/services/useOverviewPeaks'
import { usePreviousRun } from '@/services/usePreviousRun'
import { useDisplayRuns } from '@/services/useDisplayRuns'
import { useRunComparison } from '@/services/useRunComparison'
import { useRunStyles } from '@/services/useRunStyles'
import type { DynamicReportPanelConfig } from '@/services/useDynamicReport'
import {
  DisplayType,
  type DisplayConfig,
} from '../../lib/display/DisplayConfig.js'
import type { ChartConfig } from '@/lib/charts/types/ChartConfig'
import type { Series } from '@/lib/timeseries/timeSeries'
import {
  postTimeSeriesEdit,
  usePaginatedTimeSeries,
  useTimeSeries,
  type TimeSeriesQuery,
} from '../../services/useTimeSeries/index.ts'
import { configManager } from '../../services/application-config'
import { useSystemTimeStore } from '@/stores/systemTime'
import { useHeaderPeriod } from '@/services/usePeriodUse'
import { useTaskRunsStore } from '@/stores/taskRuns'
import { useUserSettingsStore } from '@/stores/userSettings'
import type { TimeSeriesEvent } from '@deltares/fews-pi-requests'
import { usePlaceOfPart, useWindowBar } from '@/components/general/windowBar'
import { useBreakpoints } from '@/services/useBreakpoints'
import { useDashboardPanel } from '@/services/useDashboardPanel'
import { usePanelContent } from '@/services/usePanelContent'
import { COLUMN_CHART_PX } from '@/lib/dashboard/column'
import { useLowLayout } from '@/services/useLowLayout'
import { onBeforeRouteUpdate, onBeforeRouteLeave } from 'vue-router'
import { until, useEventListener } from '@vueuse/core'
import { isEscapeUsedElsewhere } from '@/lib/dashboard/escape'
import { useSelectedDate } from '@/services/useSelectedDate'
import {
  getDefaultSettings,
  type ChartsSettings,
  type ComponentSettings,
} from '@/lib/topology/componentSettings'
import { useChartHandlers } from '@/services/useChartHandlers'
import { useChartZoom } from '@/services/useFetchDomain/index.ts'
import {
  getDomainWithConfigFallback,
  getSubplotWithDomain,
} from '@/lib/display/utils'
import { getViewKey } from '@/lib/display/viewKey'
import { vBelowPageHeading } from '@/directives/belowPageHeading'
import { vRestoreStyles } from '@/directives/restoreStyles'
import { convertFewsPiDateTimeToJsDate } from '@/lib/date'
import { getBrushDomain } from '@/lib/charts/brush.ts'
import { getRequestsWithThresholds } from '@/lib/charts/v5/thresholdGroups'
import { useEnsembleChartConfig } from '@/services/useEnsembleChartConfig'

const { t } = useI18n()

interface Props {
  config?: DisplayConfig
  brushChartConfig?: DisplayConfig | null
  disableThinning?: boolean
  elevationChartConfig?: DisplayConfig
  currentTime?: Date
  informationContent?: string | null
  dynamicReport?: DynamicReportPanelConfig | null
  reportSettings?: ComponentSettings
  reportNodeId?: string
  downloadReport?: boolean
  reportExportMode?: boolean
  reportToolbarTarget?: HTMLElement
  settings?: ChartsSettings
}

const emit = defineEmits<{ 'close-report-export': [] }>()
const props = withDefaults(defineProps<Props>(), {
  downloadReport: true,
  config: () => {
    return {
      title: '',
      id: '',
      nodeId: '',
      plotId: '',
      index: 0,
      displayType: DisplayType.TimeSeriesChart,
      class: '',
      requests: [],
      subplots: [],
      period: undefined,
      forecastLegend: undefined,
    }
  },
  elevationChartConfig: () => {
    return {
      title: '',
      id: '',
      nodeId: '',
      plotId: '',
      index: 0,
      displayType: DisplayType.ElevationChart,
      class: '',
      requests: [],
      subplots: [],
      period: undefined,
      forecastLegend: undefined,
    }
  },
  brushChartConfig: () => {
    return {
      title: '',
      id: '',
      nodeId: '',
      plotId: '',
      index: 0,
      displayType: DisplayType.TimeSeriesChart,
      class: '',
      requests: [],
      subplots: [],
      period: undefined,
      forecastLegend: undefined,
    }
  },
  settings: () => getDefaultSettings().charts,
})

const { selectedDate } = useSelectedDate(() => props.currentTime)
const store = useSystemTimeStore()
const userSettings = useUserSettingsStore()
const taskRunsStore = useTaskRunsStore()
const isEditing = ref(false)
const confirmationDialog = ref(false)
const { xs } = useBreakpoints()
const isLow = useLowLayout()
const { target: toolbarLine } = useWindowBar()
usePlaceOfPart(
  useTemplateRef('runLinePart'),
  useTemplateRef('runLineHome'),
  toolbarLine,
)
const chartGroup = useChartHandlers()

type SubplotListKey = 'chart' | 'elevation'

const maximizedChartSubplotId = ref<string | null>(null)
const maximizedElevationSubplotId = ref<string | null>(null)

function toggleMaximizeSubplot(list: SubplotListKey, id: string): void {
  const target =
    list === 'chart' ? maximizedChartSubplotId : maximizedElevationSubplotId
  target.value = target.value === id ? null : id
}

function getElevationChartMinWidth(subplotId: string): number {
  if (maximizedElevationSubplotId.value === null) {
    return xs.value ? 100 : 50
  }

  return maximizedElevationSubplotId.value === subplotId ? 100 : 0
}

const tab = defineModel<DisplayType>('displayType', {
  default: DisplayType.Unknown,
  required: true,
})

const fullDomain = computed(() =>
  getDomainWithConfigFallback(store.startTime, store.endTime, props.config),
)
const configuredDomain = computed(() =>
  getDomainWithConfigFallback(undefined, undefined, props.config),
)
useHeaderPeriod(
  () =>
    tab.value === DisplayType.TimeSeriesChart ||
    tab.value === DisplayType.TimeSeriesTable ||
    tab.value === DisplayType.ElevationChart,
  configuredDomain,
)
// Another selection or another configured period, but not a running period that
// moves. That can change its length: a side it does not have is the one of the
// configuration, which stays.
const periodKey = computed(() => {
  const [start, end] = fullDomain.value ?? []
  const configured = configuredDomain.value
  return JSON.stringify([
    store.periodSelectionCount,
    store.isRunningWindow
      ? [
          store.startTime ? 'running' : configured?.[0],
          store.endTime ? 'running' : configured?.[1],
        ]
      : Number(end) - Number(start),
  ])
})
// The time range the user zoomed, panned or brushed to, or undefined to show
// the whole period. Selecting a period, also the current one again, shows the
// whole period. So does another configured period, e.g. of another display.
const { visibleDomain, fetchDomain: domain } = useChartZoom({
  period: fullDomain,
  periodKey,
  overview: () => (showBrush.value ? fullBrushDomain.value : undefined),
})

// What is shown moves with the time; what is asked has some room and changes
// less often, see the store
const shownWindow = computed(() => ({
  startTime: store.startTime,
  endTime: store.endTime,
}))
const requestDomain = computed(() =>
  getDomainWithConfigFallback(
    store.requestWindow.startTime,
    store.requestWindow.endTime,
    props.config,
  ),
)

function getFullBrushDomain(chartDomain: [Date, Date] | undefined) {
  const startDate = props.brushChartConfig?.period?.startDate
  const endDate = props.brushChartConfig?.period?.endDate

  return getBrushDomain(
    startDate ? convertFewsPiDateTimeToJsDate(startDate) : undefined,
    endDate ? convertFewsPiDateTimeToJsDate(endDate) : undefined,
    chartDomain,
  )
}
const fullBrushDomain = computed(() => getFullBrushDomain(fullDomain.value))

const showBrush = computed(
  () =>
    userSettings.get('charts.brush')?.value === true && !props.disableThinning,
)
const chartOptions = computed<TimeSeriesQuery>(() => {
  const { startTime, endTime } = domain.value
  const isZoomed = startTime !== undefined && endTime !== undefined
  return {
    ...(isZoomed
      ? { startTime, endTime }
      : { ...store.requestWindow, shownPeriod: shownWindow.value }),
    ...(props.disableThinning ? {} : { thinning: true }),
  }
})

const brushOptions = computed<TimeSeriesQuery>(() => {
  const [startTime, endTime] = getFullBrushDomain(requestDomain.value)
  const [shownStart, shownEnd] = fullBrushDomain.value
  return {
    startTime,
    endTime,
    shownPeriod: { startTime: shownStart, endTime: shownEnd },
    thinning: true,
  }
})

const tableOptions = computed<TimeSeriesQuery>((previous) => {
  const periodKey = JSON.stringify([
    store.periodSelectionCount,
    store.isRunningWindow
      ? store.selectedInterval
      : [store.startTime, store.endTime],
  ])
  // The values under an edit stay, also when the period moves
  if (isEditing.value && previous?.periodKey === periodKey) return previous
  return {
    ...store.requestWindow,
    shownPeriod: shownWindow.value,
    periodKey,
  }
})

const baseUrl = configManager.get('VITE_FEWS_WEBSERVICES_URL')
const isLoadedTab = (type: DisplayType) =>
  tab.value === type && !store.isAwaitingPeriod
const {
  series: chartSeries,
  loading: isChartLoading,
  loadStatus: chartLoadStatus,
} = useTimeSeries(
  () =>
    userSettings.chartEngine === 'v5'
      ? getRequestsWithThresholds(props.config)
      : props.config.requests,
  chartOptions,
  () => isLoadedTab(DisplayType.TimeSeriesChart),
)
const { series: brushChartSeries } = useTimeSeries(
  () => props.config.requests,
  brushOptions,
  () => isLoadedTab(DisplayType.TimeSeriesChart) && showBrush.value,
)
const {
  series: tableSeries,
  loading: isTableLoading,
  refreshing: isTableRefreshing,
  isLoadingMore: isLoadingMoreTableSeries,
  canLoadMore: canLoadMoreTableSeries,
  pageUpdate: tablePageUpdate,
  loadMore: loadMoreTableSeries,
  requestRefresh: refreshTableTimeSeries,
  pauseRefresh: pauseTableRefresh,
  resumeRefresh: resumeTableRefresh,
} = usePaginatedTimeSeries(
  () => props.config.requests,
  tableOptions,
  () => isLoadedTab(DisplayType.TimeSeriesTable),
)
const { series: elevationChartSeries } = useTimeSeries(
  () => props.elevationChartConfig.requests,
  chartOptions,
  () => isLoadedTab(DisplayType.ElevationChart),
  selectedDate,
)
const isLoadingTableSeries = computed(
  () =>
    store.isAwaitingPeriod || isTableLoading.value || isTableRefreshing.value,
)

// The runs of the display, from the series of the tab that is shown: the
// chart and the table load their own series, and the other one can be older
const isRunLineTab = computed(
  () =>
    tab.value === DisplayType.TimeSeriesChart ||
    tab.value === DisplayType.TimeSeriesTable,
)
const isTableTab = computed(() => tab.value === DisplayType.TimeSeriesTable)
const {
  runs,
  replacedRunIds,
  severalRuns,
  missingPicks,
  showRunLine,
  now,
  newerRun,
  openTaskOverview,
  forecastLegend,
  runMarks,
} = useDisplayRuns(
  () => props.config,
  () => (isTableTab.value ? tableSeries.value : chartSeries.value),
  () => (isTableTab.value ? isTableLoading.value : isChartLoading.value),
)

function findSeriesHeader(
  seriesMap: Record<string, Series>,
  seriesId: string,
): Series['header'] | undefined {
  const directMatch = seriesMap[seriesId]
  if (directMatch) return directMatch.header

  const matchingEntry = Object.entries(seriesMap).find(
    ([key, series]) =>
      series.ensemble?.requestKey === seriesId ||
      key.startsWith(`${seriesId}[`) ||
      key.startsWith(`${seriesId}#`),
  )
  return matchingEntry?.[1].header
}

function resolveSeriesHeader(seriesId: string): Series['header'] | undefined {
  return (
    findSeriesHeader(tableSeries.value, seriesId) ??
    findSeriesHeader(chartSeries.value, seriesId) ??
    Object.values(tableSeries.value)[0]?.header ??
    Object.values(chartSeries.value)[0]?.header
  )
}

async function onDataChange(newData: Record<string, TimeSeriesEvent[]>) {
  const editedSeriesIds = Object.keys(newData)
  const fallbackKey = editedSeriesIds[0] ?? props.config.requests[0]?.key
  const fallbackHeader = fallbackKey
    ? resolveSeriesHeader(fallbackKey)
    : undefined
  const seriesHeaders = Object.fromEntries(
    editedSeriesIds.map((seriesId) => {
      const header = resolveSeriesHeader(seriesId)
      return [
        seriesId,
        {
          version: header?.version ?? '',
          timeZone: header?.timeZone ?? '',
        },
      ]
    }),
  )
  await postTimeSeriesEdit(
    baseUrl,
    props.config.requests,
    newData,
    fallbackHeader?.version ?? '',
    fallbackHeader?.timeZone ?? '',
    seriesHeaders,
  )
}

const subplots = computed(() =>
  props.config.subplots.map((subplot) =>
    getSubplotWithDomain(subplot, fullDomain.value),
  ),
)

/** Another display or location, not another period of the same one */
const viewKey = computed(() => getViewKey(props.config))
const shownSubplots = computed(() =>
  subplots.value.filter(
    ({ id }) =>
      maximizedChartSubplotId.value === null ||
      maximizedChartSubplotId.value === id,
  ),
)
const {
  messages: peakMessages,
  extension: periodExtension,
  extendPeriod,
  restorePeriod,
  getEdgeDay,
  staleSince: overviewStaleSince,
} = useOverviewPeaks({
  viewKey,
  charts: shownSubplots,
  series: chartSeries,
  status: () => chartLoadStatus?.value,
  period: fullDomain,
  periodKey,
  visible: visibleDomain,
})

// In a dashboard of one column the panel gets the height that its charts need
const panel = useDashboardPanel()
const chartsWindow = useTemplateRef<ComponentPublicInstance>('chartsWindow')
const heightsAroundPlot = shallowReactive(new Map<string, number>())
usePanelContent(
  'charts',
  () => chartsWindow.value?.$el as HTMLElement | undefined,
  () =>
    tab.value === DisplayType.TimeSeriesChart && shownSubplots.value.length > 0
      ? shownSubplots.value.length * COLUMN_CHART_PX
      : undefined,
  undefined,
  () => {
    const heights = shownSubplots.value.map(({ id }) =>
      heightsAroundPlot.get(id),
    )
    const known = heights.filter((height) => height !== undefined)
    return known.length > 0 ? Math.ceil(Math.max(...known)) : undefined
  },
)

const { charts: runCharts } = useRunStyles({
  // The other engine has one color for a run, as in the table
  enabled: () =>
    tab.value === DisplayType.TimeSeriesChart &&
    userSettings.chartEngine === 'v5',
  charts: subplots,
  runs,
  forecastLegend,
  series: chartSeries,
})
const styledCharts = computed(
  () => new Map(runCharts.value.map((chart) => [chart.id, chart])),
)

const {
  isAvailable: hasComparison,
  isOn: isComparisonOn,
  toggle: toggleComparison,
  show: showComparison,
  choices: comparisonChoices,
  choice: comparisonChoice,
  hasEnsembles: hasComparedEnsembles,
  state: comparisonState,
} = useRunComparison({
  enabled: () =>
    tab.value === DisplayType.TimeSeriesChart &&
    userSettings.chartEngine === 'v5',
  viewKey,
  charts: shownSubplots,
  runs,
  pickedRunIds: () => taskRunsStore.selectedTaskRunIds,
  forecastLegend,
  series: chartSeries,
  status: chartLoadStatus,
  period: fullDomain,
})
const comparisonSwitch = computed(() =>
  hasComparison.value ? { isOn: isComparisonOn.value } : null,
)

const {
  isAvailable: hasPreviousRun,
  isOn: isPreviousRunOn,
  isBusy: isPreviousRunBusy,
  toggle: togglePreviousRun,
  retry: retryPreviousRun,
  state: previousRunState,
  message: previousRunMessage,
  choices: previousRunChoices,
  choice: previousRunChoice,
  chooseSeries: choosePreviousRunOf,
} = usePreviousRun({
  baseUrl,
  // The other engine has no words for what differs
  enabled: () =>
    tab.value === DisplayType.TimeSeriesChart &&
    userSettings.chartEngine === 'v5',
  config: () => props.config,
  charts: shownSubplots,
  replacedRunIds,
  series: chartSeries,
  // The words for what differs are about the same series
  onAsk: (identity) => {
    showComparison()
    if (identity !== undefined) comparisonChoice.value = identity
  },
})
const previousRunSwitch = computed(() =>
  hasPreviousRun.value
    ? {
        isOn: isPreviousRunOn.value,
        isBusy: isPreviousRunBusy.value,
        message: previousRunMessage.value,
      }
    : null,
)
// "Try again" can take its note away before there is another one: the note
// that comes next takes the focus, unless the user moved on
const comparisonNote = useTemplateRef('comparisonNote')
const previousRunNote = useTemplateRef('previousRunNote')
let isNoteFocusLost = false
watch(previousRunState, (state) => {
  if (!state && previousRunNote.value?.hasFocus()) isNoteFocusLost = true
})
watch(
  [previousRunNote, comparisonNote],
  () => {
    const note = previousRunNote.value ?? comparisonNote.value
    if (!isNoteFocusLost || !note) return
    isNoteFocusLost = false
    if (document.activeElement === document.body) note.focus()
  },
  { flush: 'post' },
)
/** The previous run is one of the series that are compared */
function chooseComparedSeries(identity: string | undefined) {
  comparisonChoice.value = identity
  if (identity !== undefined) choosePreviousRunOf(identity)
}

const elevationChartSubplots = computed(() => {
  if (props.elevationChartConfig) {
    return props.elevationChartConfig.subplots
  } else {
    return []
  }
})

function getStateTitle(subplot: ChartConfig): string {
  if (subplots.value.length === 1) return props.config.title
  return (subplot.yAxis ?? []).flatMap((axis) => axis.label || []).join(', ')
}

function canShowTable(subplot: ChartConfig): boolean {
  return (
    props.settings.timeSeriesTable.enabled &&
    subplot.series.some((series) => series.visibleInTable)
  )
}

// Escape shows all charts again, unless something else on the page uses the
// key. Before the listeners of e.g. a dashboard, so one press goes back one
// step.
const root = useTemplateRef<HTMLElement>('root')
useEventListener(
  document,
  'keydown',
  (event: KeyboardEvent) => {
    let maximized
    if (tab.value === DisplayType.TimeSeriesChart) {
      maximized = maximizedChartSubplotId
    } else if (tab.value === DisplayType.ElevationChart) {
      maximized = maximizedElevationSubplotId
    }
    if (!maximized?.value || isEscapeUsedElsewhere(event)) return
    if (!root.value?.checkVisibility()) return
    // The focus is in the charts of another window
    const owner = (event.target as Element | null)?.closest?.(
      '[data-name="time-series-component"]',
    )
    if (owner && owner !== root.value) return
    event.preventDefault()
    maximized.value = null
  },
  { capture: true },
)

// Clear a maximized id once its subplot no longer exists in the (possibly new)
// list, or is the only one.
watch(subplots, (newSubplots) => {
  if (
    maximizedChartSubplotId.value !== null &&
    (newSubplots.length < 2 ||
      !newSubplots.some(
        (subplot) => subplot.id === maximizedChartSubplotId.value,
      ))
  ) {
    maximizedChartSubplotId.value = null
  }
})

watch(elevationChartSubplots, (newSubplots) => {
  if (
    maximizedElevationSubplotId.value !== null &&
    (newSubplots.length < 2 ||
      !newSubplots.some(
        (subplot) => subplot.id === maximizedElevationSubplotId.value,
      ))
  ) {
    maximizedElevationSubplotId.value = null
  }
})

/**
 * The stops of the charts in a low window are for a finger. The steps of a
 * mouse wheel are so short that a stop would take each of them back. They are
 * only there once the user is about to scroll: while charts are added the
 * browser would choose one of them to stay at, which need not be the first.
 */
const hasStops = ref(false)
watch(
  [() => subplots.value.map(({ id }) => id).join(), tab],
  () => (hasStops.value = false),
)

const tableConfig = ref<ChartConfig>({ id: '', title: '', series: [] })
const ensembleTableConfig = useEnsembleChartConfig(tableConfig, tableSeries)

watch(
  () => props.config.subplots,
  (newSubplots) => {
    const series = newSubplots
      .flatMap((subplot) => subplot.series)
      .filter((series) => series.visibleInTable)

    series.forEach((s) => {
      s.editable = props.config.requests.some(
        (request) => request.key === s.id && request.editRequest,
      )
    })

    tableConfig.value = {
      id: 'table',
      title: props.config.title,
      series,
    }
  },
)

watch(
  isEditing,
  () => {
    if (isEditing.value) {
      pauseTableRefresh()
    } else {
      resumeTableRefresh()
    }
    // Can't set a custom message in modern browsers
    globalThis.onbeforeunload = isEditing.value ? () => true : null
  },
  { flush: 'sync' },
)

onUnmounted(() => {
  globalThis.onbeforeunload = null
})

onBeforeRouteLeave(confirmUnsavedChanges)
onBeforeRouteUpdate((to, from) => {
  // A query update does not leave the current display.
  if (to.path !== from.path) return confirmUnsavedChanges()
})
async function confirmUnsavedChanges() {
  if (isEditing.value) {
    // For multiple simultaneous leaves set to false since confirm dialog is async
    isEditing.value = false

    confirmationDialog.value = true
    await until(confirmationDialog).toBe(false)

    if (isEditing.value) {
      return false
    }
  }
}

function onConfirmationCancel() {
  confirmationDialog.value = false
  isEditing.value = true
}

function onConfirmationLeave() {
  confirmationDialog.value = false
  isEditing.value = false
}
</script>

<style scoped>
/* In a low window a chart fills the view and the next one is a scroll away:
   gentle stops, never forced. The other tabs have none. */
@media (prefers-reduced-motion: no-preference) {
  .chart-stops {
    scroll-snap-type: y proximity;
  }
}

/* The charts of a dashboard in one column scroll in their panel rather than
   that they are too low to read, but none is higher than what one sees. In a
   low window each of them fills the view already. */
.charts-in-column > :deep(:is(.chart-v5, .chart-with-chips):not(.collapsed)) {
  /* Nor lower than what is in it */
  min-height: max(
    min(var(--column-chart-height), 100%),
    var(--chart-least-height, 0px)
  ) !important;
}
</style>
