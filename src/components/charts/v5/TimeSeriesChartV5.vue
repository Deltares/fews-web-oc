<template>
  <div
    ref="root"
    class="chart-v5 tw:flex tw:flex-col"
    :class="{
      'vertical-profile': verticalProfile,
      maximized,
      collapsed,
      low: isLow,
    }"
    :style="chartLayoutStyle"
    tabindex="-1"
  >
    <!-- Its size only changes with the width of the chart -->
    <div ref="widthProbe"></div>
    <div
      v-if="stateTitle && message"
      class="chart-state-title tw:px-2 tw:font-bold"
      :class="{ 'tw:pe-10': canMaximize }"
    >
      {{ stateTitle }}
    </div>
    <div
      v-if="!replacesPlot"
      ref="legendContainer"
      :class="{
        'chart-legend-overlay': isLegendOverlay,
        'legend-with-room': expectedLegend,
        'legend-is-partial': expectedLegend && !isLegendComplete,
      }"
    >
      <ChartLegendV5
        :class="{ 'chart-controls': isLegendOverlay }"
        :style="isLegendOverlay ? legendOverlayStyle : undefined"
        :legend="legend"
        :values="readingValues ?? legendValues"
        :now-values="nowValues"
        :value-rooms="readingValues ? readingRooms : valueRooms"
        :reserve-values="showLegendValues || isReading"
        :show-values="isTimeInView || isReading"
        :time-text="legendTime"
        :reading="isReading"
        :has-tooltip="isPlacedHere"
        :reading-text="readingText"
        :max-rows="legendRows"
        :width="width"
        :overlay="isLegendOverlay"
        :title-beside="isLow"
        :collapsed="isLegendCollapsed"
        :corner-width="legendCornerWidth"
        :get-level-report="isTimeAxis ? getLevelReportOfChart : undefined"
        @crowded="isLegendCrowded = $event"
        @toggle="toggleLine"
        @isolate="isolateLine"
      />
      <!-- Only its room, so the charts below do not move when it is there -->
      <ChartLegendV5
        v-if="expectedLegend"
        class="tw:box-border"
        :style="{ minHeight: `${formerLegendHeight}px` }"
        room-only
        data-legend-room
        :legend="expectedLegend"
        :value-rooms="expectedRooms"
        :reserve-values="showLegendValues"
        :max-rows="getLegendRows(expectedLegend)"
        :width="width"
        :title-beside="isLow"
        :corner-width="legendCornerWidth"
      />
    </div>
    <div
      ref="cornerActions"
      class="chart-corner-actions"
      :class="{ 'chart-corner-row': isCornerInRow }"
    >
      <ChartImageActions
        v-if="imageActions && image.available"
        :image="image"
        :title="chartName"
      />
      <UiIconButton
        v-if="canMaximize"
        class="chart-maximize-btn"
        :icon="maximized ? 'mdi-arrow-collapse' : 'mdi-arrow-expand'"
        :label="
          maximized ? $t('common.restoreChart') : $t('common.maximizeChart')
        "
        @click="emit('toggle-maximize')"
      />
    </div>
    <div
      v-if="!message && partlyFailed"
      ref="failedMessage"
      class="tw:flex tw:justify-center tw:px-8"
    >
      <ChartStateMessage
        type="error"
        :text="$t('charts.someLoadFailed')"
        :action-label="$t('charts.tryAgain')"
        :loading="isRetrying"
        @action="retry"
      />
    </div>
    <div
      class="chart-body"
      :class="{
        'with-message': replacesPlot,
        'with-overlay': message?.overPlot,
      }"
      :style="chartContainerStyle"
    >
      <!-- For who cannot see the chart. Not said by itself when it changes. -->
      <p v-if="inWords" :id="inWordsId" class="tw:sr-only" data-chart-in-words>
        {{ inWords }}
      </p>
      <div
        ref="chartContainer"
        class="chart-container"
        :class="{ reading: isReading }"
        v-bind="imageAttributes"
      ></div>
      <HighestLabels :labels="highestLabels" :colors="lineColors" />
      <div
        v-if="message"
        :class="message.overPlot ? 'chart-no-values' : 'chart-message'"
        :style="message.overPlot ? plotAreaStyle : undefined"
      >
        <ChartStateMessage
          :type="message.type"
          :text="message.text"
          :detail="message.detail"
          :action-label="message.actionLabel"
          :loading="message.loading"
          :fitted-label="collapsed && showResetZoom ? resetZoomText : undefined"
          :fit-key="`${width} ${margin.left} ${margin.right}`"
          @action="message.action?.()"
        >
          <template v-if="showResetZoom" #default="{ compact }">
            <!-- One element in both forms, so it keeps the focus -->
            <ResetZoomButton
              :period="visiblePeriod"
              :compact="compact"
              :touch="isZoomedByTouch"
              @click="resetZoom"
            />
          </template>
        </ChartStateMessage>
      </div>
      <ResetZoomButton
        v-else-if="showResetZoom"
        ref="plotResetZoom"
        class="chart-reset-zoom"
        :style="resetZoomStyle"
        :period="visiblePeriod"
        :compact="isResetZoomCompact"
        :touch="isZoomedByTouch"
        @click="resetZoom"
      />
    </div>
    <div v-show="!collapsed" ref="brushContainer" class="brush-container">
      <slot name="brush" :margin />
    </div>
  </div>
</template>

<script setup lang="ts">
import ChartImageActions from '@/components/charts/v5/ChartImageActions.vue'
import ChartStateMessage from '@/components/charts/ChartStateMessage.vue'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import { formatBarEntry } from '@/lib/charts/v5/barTooltip'
import { getAxisTimeZone } from '@/lib/charts/timeZone'
import { useDisplayDateFormat } from '@/services/useDisplayDateFormat'
import {
  computed,
  ref,
  shallowRef,
  useId,
  useTemplateRef,
  watch,
  type CSSProperties,
} from 'vue'
import { useEventListener, useResizeObserver } from '@vueuse/core'
import { useI18n } from 'vue-i18n'
import {
  ModifierKey,
  handleCache,
  type DomainChangeSource,
  type LegendEntry,
  type TooltipEntryContext,
  crosshair,
  crossSectionSelect,
  currentTime,
  pan,
  timeMarkers,
  tooltip,
  touchGestures,
  zoom,
} from '@deltares/fews-web-oc-charts'
import { getFullButtonWidth } from '@/components/charts/fittedButton'
import { getNumberOfLines } from '@/components/charts/useChartLegend'
import ChartLegendV5 from './ChartLegendV5.vue'
import HighestLabels from './HighestLabels.vue'
import ResetZoomButton from './ResetZoomButton.vue'
import {
  getChartState,
  isEmptyState,
  type ChartStateResult,
} from '@/lib/charts/chartState'
import {
  formatPeriodEnds,
  formatVisiblePeriod,
} from '@/lib/charts/formatPeriod'
import { formatCrossSectionEndedAt } from '@/lib/charts/v5/formatEndedAt'
import { hasTimeInPeriod } from '@/lib/charts/v5/hasTimeInPeriod'
import { formatNumber } from '@/lib/charts/v5/formatNumber'
import { findMarkSource, getMarkUnit } from '@/lib/charts/v5/chartMarks'
import { getExpectedLegend, hasSeries } from '@/lib/charts/v5/expectedLegend'
import {
  getOverlayLegendHeight,
  getSymbolColor,
  type ChartLegendModel,
} from '@/lib/charts/v5/legend'
import {
  hasThresholdUnitRoom,
  isCrowdedPlot,
  isLegendTooHigh,
  isSmallPlot,
} from '@/lib/charts/v5/plotSize'
import { isThresholdEntry } from '@/lib/charts/v5/thresholds'
import { findLegendLevels, useThresholds } from '@/lib/charts/v5/useThresholds'
import { getLevelReport } from '@/lib/charts/v5/levelReport'
import { useHighestLabels } from '@/lib/charts/v5/useHighestLabels'
import { useLoadedPeriods } from '@/lib/charts/v5/useLoadedPeriods'
import { useTouchReading } from '@/lib/charts/v5/useTouchReading'
import { useTouchTooltip } from '@/lib/charts/v5/useTouchTooltip'
import { useTouchZoom } from '@/lib/charts/v5/useTouchZoom'
import { getValueDigits } from '@/lib/charts/v5/legendValues'
import { isSameTimeRange } from '@/lib/charts/zoom'
import { usePlotLegend } from '@/lib/charts/v5/usePlotLegend'
import type {
  TimeSeriesChartProps,
  ChartMargin,
} from '@/lib/charts/types/TimeSeriesChartProps'
import {
  createTooltipFormatters,
  createTooltipRows,
} from '@/lib/charts/v5/tooltipText'
import {
  getLabel,
  hasRightYAxis,
  toPlotConfig,
} from '@/lib/charts/v5/toPlotConfig'
import { useChartInWords } from '@/lib/charts/v5/useChartInWords'
import { LONG_PERIOD } from '@/lib/charts/v5/chartInWords'
import { createChosenTimeFormat } from '@/lib/charts/v5/chosenTimeLabel'
import { useFittedAxisTitles } from '@/lib/charts/v5/useFittedAxisTitles'
import { useCoveredChosenTime } from '@/lib/charts/v5/useCoveredChosenTime'
import { useTimeLabelsBesideCorner } from '@/lib/charts/v5/useTimeLabelsBesideCorner'
import { useWholeEdgeLabels } from '@/lib/charts/v5/useWholeEdgeLabels'
import { useCoveredTimeLabels } from '@/lib/charts/v5/useCoveredTimeLabels'
import { usePlot } from '@/lib/charts/v5/usePlot'
import { useNowValues } from '@/lib/charts/v5/useNowValues'
import { useRunLabels } from '@/lib/charts/v5/useRunLabels'
import type { EndLabel, UprightLabel } from '@/lib/charts/v5/endLabels'
import { useSeriesStores } from '@/lib/charts/v5/useSeriesStores'
import { systemTimeAuthority } from '@/services/system-time'
import { useSystemTimeStore } from '@/stores/systemTime'
import { useUserSettingsStore } from '@/stores/userSettings'
import { useInputModality } from '@/services/useBreakpoints'
import { useDensity } from '@/services/useDensity'
import { useLowLayout } from '@/services/useLowLayout'
import { useTheme } from '@/services/useTheme'
import { useChartHandlers } from '@/services/useChartHandlers'
import { useChartImage } from '@/services/useChartImage'
import { getChartName } from '@/lib/charts/v5/plotImage'
import {
  initializeV5ElevationScale,
  initializeV5TimeScale,
  resetTimeScaleDomain,
  updateTimeScaleDomain,
  watchTimeScaleReset,
} from '@/services/useChartHandlers/v5'

const props = defineProps<TimeSeriesChartProps>()
// Domain changes by the user; autoscale and api changes are made by the chart
const USER_DOMAIN_SOURCES = new Set<DomainChangeSource>([
  'zoom',
  'wheel',
  'pan',
  'brush',
  'reset',
])
const emit = defineEmits<{
  'toggle-maximize': []
  'show-table': []
  /** Of the title, the legend and the overview around the plot, not on it */
  'height-around-plot': [height: number]
}>()
const domain = defineModel<[Date, Date]>('domain')
const isLow = useLowLayout()
const chartGroup = props.group ?? useChartHandlers()
const root = useTemplateRef<HTMLElement>('root')
const chartContainer = useTemplateRef<HTMLElement>('chartContainer')
const legendContainer = useTemplateRef<HTMLElement>('legendContainer')
const brushContainer = useTemplateRef<HTMLElement>('brushContainer')
const widthProbe = useTemplateRef<HTMLElement>('widthProbe')
const cornerActions = useTemplateRef<HTMLElement>('cornerActions')
const failedMessage = useTemplateRef<HTMLElement>('failedMessage')
const cornerWidth = ref(0)
const cornerHeight = ref(0)
const failedMessageHeight = ref(0)
const width = ref(0)
const legendContainerHeight = ref(0)
const brushContainerHeight = ref(0)
// Observed high in the tree, so what a new width changes further down is laid
// out in the same frame, without a ResizeObserver loop
useResizeObserver(
  widthProbe,
  ([entry]) => (width.value = entry.contentRect.width),
)
useResizeObserver(
  legendContainer,
  ([entry]) => (legendContainerHeight.value = entry.contentRect.height),
)
useResizeObserver(
  failedMessage,
  ([entry]) => (failedMessageHeight.value = entry.contentRect.height),
)
useResizeObserver(cornerActions, ([entry]) => {
  cornerWidth.value = entry.contentRect.width
  cornerHeight.value = entry.contentRect.height
})
useResizeObserver(
  brushContainer,
  ([entry]) => (brushContainerHeight.value = entry.contentRect.height),
)
const userSettings = useUserSettingsStore()
const systemTimeStore = useSystemTimeStore()
const { t, locale } = useI18n()
const { d } = useDisplayDateFormat()
const margin = ref<ChartMargin>({})
const plotSize = ref({ width: 0, height: 0 })
/** The last one while the chart is not shown */
const plotWidth = computed<number | undefined>(
  (before) => Math.round(plotSize.value.width) || before,
)
/** Only for bars the width says how they are drawn */
const hasBars = computed(() =>
  props.config.series.some(({ type }) => type === 'bar'),
)
const isPlotSmall = ref(false)
const isPlotCrowded = ref(false)
const coversLowPlot = ref(false)
const hasUnitRoom = ref(true)

function getXAxis() {
  return props.config.xAxis?.find((candidate) =>
    ['bottom', 'top'].includes(candidate.position ?? 'bottom'),
  )
}

// Not the case in e.g. a correlation chart, which must not use the shared time
// scale or show times
const isTimeAxis = computed(
  () => !props.verticalProfile && (getXAxis()?.kind ?? 'time') === 'time',
)

function configuredDomain(): [Date, Date] | [number, number] | undefined {
  const values = getXAxis()?.domain
  if (!values) return undefined
  if (values[0] instanceof Date && values[1] instanceof Date) {
    return [values[0], values[1]]
  }
  return [Number(values[0]), Number(values[1])]
}

function initializeSharedScale() {
  if (props.verticalProfile) {
    initializeV5ElevationScale(
      chartGroup.v5,
      props.config.yAxis?.find((axis) =>
        ['left', 'right'].includes(axis.position ?? 'left'),
      ),
    )
  } else if (isTimeAxis.value) {
    initializeV5TimeScale(
      chartGroup.v5,
      'timeScale',
      configuredDomain() ?? domain.value,
    )
  }
}

initializeSharedScale()
if (isTimeAxis.value && chartGroup.v5) {
  updateTimeScaleDomain(chartGroup.v5.timeScale, domain.value)
}

const zoomInteraction = zoom({
  mode: 'auto',
  wheel: userSettings.scrollZoomMode,
  wheelModifier: userSettings.scrollZoomModifierKey,
  modifier: getDragZoomModifier(),
  // Clears the zoomed domain, so the scales show their default domain, which
  // follows the period
  reset: 'full',
})
const panInteraction = pan({
  mode: props.verticalProfile ? 'y' : 'x',
  modifier: userSettings.panModifierKey,
})
const crosshairInteraction = crosshair({
  mode: props.verticalProfile ? 'y' : 'x',
  pointer: props.verticalProfile
    ? chartGroup.v5?.elevationPointer
    : chartGroup.v5?.pointer,
  labels: props.verticalProfile ? { y: 'y0' } : { x: 'x' },
})
function createFormatEndedAt() {
  return (endedAt: number) =>
    formatCrossSectionEndedAt(
      endedAt,
      crossSectionInteraction.value.get() ?? endedAt,
      d,
    )
}

const currentTimeInteraction = currentTime({
  x: 'x',
  clock: chartGroup.v5?.clock,
  text: t('charts.now'),
  label: 'none',
  futureTint: true,
  style: 'plain',
})
const timeMarkersInteraction = timeMarkers({
  x: 'x',
  markers: [],
  style: 'plain',
})
const crossSectionInteraction = crossSectionSelect(
  props.highlightTime?.getTime(),
  undefined,
  {
    x: 'x',
    marks: 'all',
    draggable: false,
    missing: 'ended',
    labelColor: 'neutral',
    formatEndedAt: createFormatEndedAt(),
  },
)
const getUnit = (markId: string) =>
  getMarkUnit(findMarkSource(markId, props.config, props.series))

function getTooltipOptions() {
  return isTimeAxis.value
    ? {
        layout: 'columns' as const,
        ...createTooltipFormatters(
          t,
          d,
          (formatMissing) => tooltipInteraction.update({ formatMissing }),
          getUnit,
        ),
      }
    : {
        layout: 'inline' as const,
        formatHeader: undefined,
        formatEntry: (_entry: unknown, context: TooltipEntryContext) =>
          formatBarEntry(context, getUnit),
      }
}

const tooltipInteraction = tooltip({
  axis: props.verticalProfile ? 'y' : 'x',
  position: props.verticalProfile ? 'top' : 'right',
  // A row for each series, also one without a value at the pointer
  missing: 'show',
  ...createTooltipRows(t),
  ...getTooltipOptions(),
  crosshair: crosshairInteraction,
  // Set below: only when the legend does not have the values at the line
  pinned: false,
  formatValue: (value, context) =>
    isTimeAxis.value && context.axis === 'x' && typeof value === 'number'
      ? d(value, 'dateTimeSeconds')
      : context.defaultText,
  formatUnit: ({ axis, mark }) => {
    const valueAxis = props.verticalProfile ? 'x' : 'y'
    return axis === valueAxis && mark.id ? getUnit(mark.id) : ''
  },
})
const touchInteraction = touchGestures({
  axis: props.verticalProfile ? 'y' : 'x',
})
const baseInteractions = [
  touchInteraction,
  zoomInteraction,
  panInteraction,
  crosshairInteraction,
  tooltipInteraction,
  crossSectionInteraction,
]
const timeInteractions = [
  touchInteraction,
  zoomInteraction,
  panInteraction,
  crosshairInteraction,
  tooltipInteraction,
  timeMarkersInteraction,
  crossSectionInteraction,
]
// Without an answer from FEWS the current time is only the clock of this
// computer, so there is no Now line
const timeInteractionsWithNow = [...timeInteractions, currentTimeInteraction]
const valueInteractions = [
  touchInteraction,
  zoomInteraction,
  panInteraction,
  crosshairInteraction,
  tooltipInteraction,
]

// The configured period, not the zoomed one, so the plot does not jump while
// zooming or panning
const periodStart = computed(() => Number(configuredDomain()?.[0]))
const periodEnd = computed(() => Number(configuredDomain()?.[1]))
// Decided for the period and the marks, not while time passes
const hasTimeLabels = computed(() =>
  hasTimeInPeriod(
    [
      ...(props.runMarks ?? []).map((mark) => mark.time.getTime()),
      ...(systemTimeStore.hasServerTime
        ? [systemTimeAuthority.now().getTime()]
        : []),
    ],
    [periodStart.value, periodEnd.value],
  ),
)

function getInteractions() {
  // An empty plot has nothing to point at or to zoom into, unless the user
  // zoomed and has to be able to get out
  if (emptyState.value && !domain.value) return []
  if (props.verticalProfile) return baseInteractions
  if (!isTimeAxis.value) return valueInteractions
  return systemTimeStore.hasServerTime
    ? timeInteractionsWithNow
    : timeInteractions
}

function getDragZoomModifier(): ModifierKey {
  return userSettings.panModifierKey === ModifierKey.None
    ? ModifierKey.Shift
    : ModifierKey.None
}

const chartName = computed(() => getChartName(props.config, props.imageTitle))
const hasRightAxis = computed(() => hasRightYAxis(props.config.yAxis))
/** Below this width the plot needs the room beside it for itself */
const NARROW_PX = 480
/**
 * The buttons are beside a legend above the plot, so the plot can be as wide as
 * the chart. A column of two ends above the plot when the legend has a title;
 * one series without that has a row of buttons beside it. Several series
 * without a title keep the column beside the plot: next to a row of buttons
 * they could need another row, and the height of the plot goes first.
 */
const isNarrow = computed(() => {
  const { title, items } = placedLegend.value
  return (
    !!props.imageActions &&
    // There the title and the entries share a row
    !isLow.value &&
    width.value > 0 &&
    width.value < NARROW_PX &&
    props.settings.legend.placement === 'above chart' &&
    getLegendRows(placedLegend.value) > 0 &&
    (title === undefined ? items.length === 1 : items.length > 0)
  )
})
const isCornerInRow = computed(
  () =>
    hasRightAxis.value ||
    (isNarrow.value && placedLegend.value.title === undefined),
)
// Room in the plot for the buttons, set below once the plot is drawn
const cornerRoom = shallowRef<{ width: number; height: number }>()

/** In a low window each chart fills the view, whatever its weight */
const plotWeight = computed(() =>
  isLow.value ? undefined : props.config.plotWeight,
)

const chartState = computed<ChartStateResult>((previous) => {
  if (!props.loadStatus) return { state: 'ok', failedKeys: [], data: '' }
  const configured = configuredDomain()
  return getChartState(props.config, props.series, props.loadStatus, {
    previous,
    period:
      isTimeAxis.value && configured
        ? (domain.value ?? (configured as [Date, Date]))
        : undefined,
  })
})
// Also used for the plot configuration, so it cannot depend on the plot error
const emptyState = computed(() => {
  const { state } = chartState.value
  return !props.notice && isEmptyState(state) ? state : undefined
})
const partlyFailed = computed(
  () =>
    chartState.value.state === 'ok' && chartState.value.failedKeys.length > 0,
)
const isRetrying = computed(() =>
  chartState.value.failedKeys.some((key) =>
    props.loadStatus?.retryingKeys.includes(key),
  ),
)

function retry() {
  props.loadStatus?.retry(chartState.value.failedKeys)
}

interface Message {
  type: 'info' | 'error'
  text: string
  detail?: string
  actionLabel?: string
  loading?: boolean
  action?: () => void
  /** Over the axes of the plot, instead of in place of the plot */
  overPlot?: boolean
}

/** What was asked, which is the visible range when zoomed */
function getLoadedPeriod(): [Date, Date] | undefined {
  const [start, end] = props.loadStatus?.period ?? configuredDomain() ?? []
  return start instanceof Date && end instanceof Date ? [start, end] : undefined
}

const emptyText = computed<string>((previous) => {
  // Says nothing about a new period before it is loaded
  if (chartState.value.isPrevious && previous) return previous
  const key = emptyState.value === 'unreliable' ? 'onlyUnreliable' : 'noValues'
  const period = getLoadedPeriod()
  return period
    ? t(`charts.${key}`, formatPeriodEnds(...period))
    : t(`charts.${key}InPeriod`)
})
/** The one message of the chart, the first of these that applies */
const message = computed<Message | undefined>(() => {
  if (props.notice) {
    const { retry, ...notice } = props.notice
    return retry
      ? { ...notice, actionLabel: t('charts.tryAgain'), action: retry }
      : notice
  }
  if (chartState.value.state === 'failed') {
    return {
      type: 'error',
      text: t('charts.loadFailed'),
      actionLabel: t('charts.tryAgain'),
      loading: isRetrying.value || chartState.value.isPrevious,
      action: retry,
    }
  }
  const showTable = props.canShowTable
    ? {
        actionLabel: t('charts.showAsTable'),
        action: () => emit('show-table'),
      }
    : {}
  if (plotError.value) {
    // Values that are words are drawn on a band axis, which is not supported
    return props.config.yAxis?.some((axis) => axis.kind === 'band')
      ? { type: 'info', text: t('charts.textValues'), ...showTable }
      : { type: 'info', text: t('common.chartUnavailable') }
  }
  if (emptyState.value) {
    return {
      type: 'info',
      text: emptyText.value,
      overPlot: true,
      ...(emptyState.value === 'unreliable' ? showTable : {}),
    }
  }
  return undefined
})
const replacesPlot = computed(() => !!message.value && !message.value.overPlot)
// A chart with a message is low to leave the room to the other charts. Alone it
// keeps its height, so nothing jumps.
const collapsed = computed(
  () => !!message.value && !!props.canMaximize && !props.maximized,
)

const plotAreaStyle = computed<CSSProperties>(() => ({
  marginTop: `${margin.value.top ?? 0}px`,
  marginRight: `${margin.value.right ?? 0}px`,
  marginBottom: `${margin.value.bottom ?? 0}px`,
  marginLeft: `${margin.value.left ?? 0}px`,
}))

/** Between the edge of the plot and what lies on it */
const PLOT_INSET = 4

// Inside the plot, in the corner opposite to a legend that lies on it
const resetZoomStyle = computed<CSSProperties>(() => {
  const { placement } = props.settings.legend
  const atBottom = placement.startsWith('upper')
  const atLeft = placement === 'upper right' || placement === 'lower right'
  const { top = 0, right = 0, bottom = 0, left = 0 } = margin.value
  return {
    ...(atBottom
      ? { bottom: `${bottom + PLOT_INSET}px` }
      : { top: `${top + PLOT_INSET}px` }),
    ...(atLeft
      ? { left: `${left + PLOT_INSET}px` }
      : { right: `${right + PLOT_INSET}px` }),
  }
})

const visiblePeriod = computed(() =>
  isTimeAxis.value && domain.value
    ? formatVisiblePeriod(...domain.value)
    : undefined,
)
const resetZoomText = computed(
  () => visiblePeriod.value ?? t('charts.resetZoom'),
)
const plotResetZoom =
  useTemplateRef<InstanceType<typeof ResetZoomButton>>('plotResetZoom')
const isResetZoomCompact = ref(false)

watch(
  () => [plotResetZoom.value, resetZoomText.value, width.value, margin.value],
  () => {
    const button = plotResetZoom.value?.$el as HTMLElement | undefined
    if (!button) return
    const { left = 0, right = 0 } = margin.value
    isResetZoomCompact.value =
      getFullButtonWidth(button, isResetZoomCompact.value) >
      width.value - left - right - 2 * PLOT_INSET
  },
  { flush: 'post' },
)

function resetZoom() {
  zoomInteraction.reset()
  // A zoom that was set by the application is not one of the interaction
  domain.value = undefined
  // The button disappears, so the focus would be lost
  root.value?.focus({ preventScroll: true })
}

/** The least height of the plot with its axes, as `.chart-body` has it */
const LEAST_BODY_HEIGHT = 160

const chartLayoutStyle = computed<CSSProperties>(() => {
  const flexDirection = props.settings.legend.placement.includes('under')
    ? 'column-reverse'
    : 'column'
  if (collapsed.value) return { flexDirection }

  // The height stays known after a legend in the flow is gone
  const legendHeight =
    legendContainer.value && !isLegendOverlay.value
      ? legendContainerHeight.value
      : 0
  const around = brushContainerHeight.value + legendHeight

  if (plotWeight.value === undefined) {
    // These have rules of their own
    if (props.maximized || props.verticalProfile) return { flexDirection }
    // Not lower than what is in it, so it does not lie under the next one. In
    // px, as WebKit lets `max-height` win over `min-height: min-content`.
    const failedHeight = partlyFailed.value ? failedMessageHeight.value : 0
    const height = `${around + failedHeight + LEAST_BODY_HEIGHT}px`
    // The variable is for a panel that has a least height of its own
    return { flexDirection, minHeight: height, '--chart-least-height': height }
  }

  const top = margin.value.top ?? 0
  const bottom = margin.value.bottom ?? 0
  const basis = top + bottom + around
  return {
    flexDirection,
    flexBasis: `${basis}px`,
    flexGrow: plotWeight.value,
    flexShrink: 0,
    minHeight: `${basis + Math.max(plotWeight.value, 80)}px`,
  }
})

const chartContainerStyle = computed<CSSProperties>(() => {
  if (plotWeight.value === undefined || collapsed.value) return {}
  const axisHeight = 25 + 40 // axis.top + axis.bottom
  return {
    flex: `${plotWeight.value} 0 ${axisHeight}px`,
    minHeight: 0,
  }
})

const stores = useSeriesStores(() =>
  props.verticalProfile ? {} : props.series,
)
const { name: chartTheme } = useTheme()
watch(width, (chartWidth) => {
  // Not laid out, e.g. next to a maximized chart
  if (chartWidth === 0) return
  hasUnitRoom.value = hasThresholdUnitRoom(chartWidth, hasUnitRoom.value)
})
const thresholds = useThresholds({
  config: () => props.config,
  series: () => props.series,
  pendingKeys: () => props.loadStatus?.pendingKeys ?? [],
  enabled: () => !props.verticalProfile,
})
const getThresholdItems = (entries: readonly LegendEntry[]) =>
  thresholds.getLegendItems(entries, t('charts.thresholds'))
const hiddenMarks = shallowRef<ReadonlySet<string>>(new Set())
const endLabels = shallowRef<EndLabel[]>([])
const uprightLabels = shallowRef<UprightLabel[]>([])
const handles = handleCache()
function getPlotConfig() {
  return toPlotConfig(
    props.config,
    stores.value,
    props.settings,
    {
      domain: domain.value,
      locale: locale.value,
      theme: chartTheme.value,
      colorContrast: userSettings.chartColorContrast,
      themeElement: chartContainer.value ?? undefined,
      verticalProfile: props.verticalProfile,
      plugins: getInteractions(),
      hasTimeLabels: hasTimeLabels.value,
      corner: cornerRoom.value,
      crosshair: crosshairInteraction,
      handles,
      thresholds: thresholds.levels.value,
      hiddenThresholds: thresholds.hiddenIds.value,
      hiddenMarks: hiddenMarks.value,
      plotWidth: hasBars.value ? plotWidth.value : undefined,
      forecastLegend: props.forecastLegend,
      endLabels: endLabels.value,
      uprightLabels: uprightLabels.value,
      hasThresholdUnitRoom: hasUnitRoom.value,
      sharedTimeScale: isTimeAxis.value ? chartGroup.v5?.timeScale : undefined,
      sharedElevationScale: chartGroup.v5?.elevationScale,
      align: props.verticalProfile ? undefined : chartGroup.v5?.align,
    },
    props.series,
  )
}
const { plot, error: plotError } = usePlot(chartContainer, getPlotConfig)
const { isZoomed, isZoomedByTouch } = useTouchZoom(
  chartContainer,
  plot,
  zoomInteraction,
  {
    touched: chartGroup.v5?.touchedScales ?? new Set(),
    // Without a zoom by the user, e.g. in a chart that was not there yet
    otherZoomed: () => (isTimeAxis.value && domain.value ? ['x'] : []),
  },
)
const showResetZoom = computed(() =>
  isTimeAxis.value
    ? domain.value !== undefined || isZoomed.value
    : // A double click resets it, but a double tap reads two values
      isZoomed.value && isZoomedByTouch.value,
)
const {
  position: readingPosition,
  view: readingView,
  isPlacedHere,
} = useTouchReading(plot, touchInteraction, {
  root: () => root.value,
  scale: () =>
    props.verticalProfile ? { id: 'y0', axis: 'y' } : { id: 'x', axis: 'x' },
  pointer: () =>
    props.verticalProfile
      ? chartGroup.v5?.elevationPointer
      : chartGroup.v5?.pointer,
  chartId: () => props.config.id,
})
// The image with a name is the container, not one without a name in it
watch(plot, (current) => current?.element.removeAttribute('role'), {
  flush: 'sync',
})

const highlightMs = computed(() =>
  isTimeAxis.value ? props.highlightTime?.getTime() : undefined,
)
const {
  legend,
  getSource,
  getBars,
  visiblePeriod: plotPeriod,
  values: legendValues,
  valueRooms,
  readingValues,
  readingRooms,
  isTimeInView,
  labelCount,
  getValueText,
  getDigits,
} = usePlotLegend(plot, {
  config: () => props.config,
  series: () => props.series,
  forecastLegend: () => props.forecastLegend,
  time: () => highlightMs.value,
  getThresholdItems,
  selection: crossSectionInteraction,
  reading: () =>
    readingPosition.value !== undefined && isTimeAxis.value
      ? Math.round(readingPosition.value)
      : readingPosition.value,
  readingAxis: () => {
    if (isTimeAxis.value) return 'time'
    return props.verticalProfile ? 'y' : 'x'
  },
})
const isReading = computed(() => readingValues.value !== undefined)

/** Not known without a status */
const isLoadingSeries = computed(() => {
  const pending = new Set(props.loadStatus?.pendingKeys)
  return props.config.series.some(({ dataResources }) =>
    dataResources.some((key) => pending.has(key)),
  )
})
const configuredLegend = computed(() =>
  getExpectedLegend(props.config, props.forecastLegend),
)
/** The plot has an entry for each series that is in the answers */
const isLegendComplete = computed(() => {
  const arrived = getExpectedLegend({
    ...props.config,
    series: props.config.series.filter((item) => hasSeries(item, props.series)),
  })
  return (
    legend.value.items.filter(({ levels }) => !levels).length >=
    arrived.items.length
  )
})
/** In ms: the plot has its legend, and that its rows, just after the series */
const LEGEND_DELAY = 100
/**
 * And when the plot has no entry for a series that is there. A slow device
 * draws the plots only when the series of all charts are there.
 */
const INCOMPLETE_LEGEND_DELAY = 1000
/** Of these the legend was there: other values do not change its size */
const seriesWithLegend = ref<string>()
/** Not when the series are there at once */
const keepsLegendRoom = ref(false)
/** Of the series before, whose legend is still shown while the others load */
const formerLegendHeight = ref(0)
watch(
  [
    () => JSON.stringify(props.config.series.map(getLabel)),
    () =>
      isLoadingSeries.value ||
      (!isLegendComplete.value && !!props.loadStatus?.pendingKeys.length),
    isLegendComplete,
  ],
  ([series, isLoading, isComplete], _before, onCleanup) => {
    if (series === seriesWithLegend.value) return
    if (seriesWithLegend.value !== undefined) {
      formerLegendHeight.value = legendContainerHeight.value
    }
    // Not those of before either, when the chart gets them back
    seriesWithLegend.value = undefined
    if (isLoading) {
      keepsLegendRoom.value = true
      return
    }
    if (!keepsLegendRoom.value) {
      if (isComplete) seriesWithLegend.value = series
      return
    }
    const timer = setTimeout(
      () => {
        seriesWithLegend.value = series
        keepsLegendRoom.value = false
      },
      isComplete ? LEGEND_DELAY : INCOMPLETE_LEGEND_DELAY,
    )
    onCleanup(() => clearTimeout(timer))
  },
  { immediate: true },
)
/** Until all series are there; the legend of the first ones is smaller */
const expectedLegend = computed(() => {
  // Also below a message over the plot: that chart keeps its legend
  if (!keepsLegendRoom.value || replacesPlot.value || isLegendOverlay.value) {
    return undefined
  }
  const { items, title } = configuredLegend.value
  // The levels of the thresholds do not wait for the series
  const levels = legend.value.items.filter((item) => item.levels)
  return items.length > 0 ? { title, items: [...items, ...levels] } : undefined
})
const placedLegend = computed(() => expectedLegend.value ?? legend.value)
/** About as wide as values are, which are not known yet */
const expectedRooms = computed(
  () =>
    new Map(expectedLegend.value?.items.map(({ id }) => [id, [['000.00']]])),
)

/** The place of the reading line on an axis without time */
function formatPosition(position: number) {
  const { yAxis } = props.config
  const axis = props.verticalProfile
    ? yAxis?.find(({ position = 'left' }) =>
        ['left', 'right'].includes(position),
      )
    : getXAxis()
  const digits = getValueDigits(readingView.value ?? [0, 1])
  const text = formatNumber(position, digits)
  return axis?.unit ? `${text} ${axis.unit}` : text
}

/** What the values in the list of all series are of */
const legendTime = computed(() => {
  const position = readingPosition.value ?? highlightMs.value
  if (position === undefined) {
    return shownNow.value === undefined
      ? undefined
      : `${t('charts.now')} · ${d(shownNow.value, 'dateTime')}`
  }
  return isTimeAxis.value ? d(position, 'dateTime') : formatPosition(position)
})
/** For the legend, only when the selected time is in view as well */
const readingText = computed(() =>
  isTimeAxis.value && readingPosition.value !== undefined && isTimeInView.value
    ? d(readingPosition.value, 'shortDateTime')
    : undefined,
)
// Only of bars, as those next to a hidden one get its room
watch(
  () =>
    legend.value.items
      .filter(({ hidden }) => hidden)
      .flatMap(({ markIds }) => markIds)
      .filter(
        (id) =>
          findMarkSource(id, props.config, props.series)?.item.type === 'bar',
      ),
  (ids) => {
    const isSame =
      ids.length === hiddenMarks.value.size &&
      ids.every((id) => hiddenMarks.value.has(id))
    if (!isSame) hiddenMarks.value = new Set(ids)
  },
)
/** By their place in the chart, as in the ids of their marks */
const hiddenSeries = computed(
  () =>
    new Set(
      legend.value.items
        .filter(({ hidden }) => hidden)
        .flatMap(({ markIds }) => markIds.map((id) => Number.parseInt(id, 10))),
    ),
)
const { name: density, isTouch: isTouchDensity } = useDensity()
const { coarsePointer } = useInputModality()
/**
 * A small plot for a finger, which has no pointer that rests on a value: it
 * shows a few by itself, until there is a chosen time or a reading line
 */
const isGlance = computed(
  () =>
    isPlotSmall.value &&
    (isTouchDensity.value || coarsePointer.value) &&
    isTimeAxis.value &&
    !message.value &&
    highlightMs.value === undefined &&
    !isReading.value,
)
const nowMinute = computed(() =>
  systemTimeStore.hasServerTime
    ? Math.floor(systemTimeStore.systemTime.getTime() / 60_000) * 60_000
    : undefined,
)
const getLoadState = useLoadedPeriods(
  () => props.loadStatus,
  () => props.loadStatus?.requestedPeriod ?? getLoadedPeriod(),
)
/** Without the Now line in view a value of now would be of no place */
const shownNow = computed(() => {
  const now = nowMinute.value
  if (!isGlance.value || now === undefined || !plotPeriod.value)
    return undefined
  const [start, end] = plotPeriod.value
  return now >= start && now <= end ? now : undefined
})
const nowValues = useNowValues({
  legend: () => legend.value,
  now: () => shownNow.value,
  getSource,
  getBars,
  getDigits,
  getLoadState,
})
/** Lazy, so only worked out for the open list, once for each answer */
const levelReport = computed(() =>
  getLevelReport({
    config: props.config,
    resources: props.series,
    levels: thresholds.levels.value,
    legendItems: legend.value.items,
    getLoadState,
    period: getLoadedPeriod(),
  }),
)
const getLevelReportOfChart = () => levelReport.value
const inWordsId = useId()
const inWords = useChartInWords(
  root,
  () => {
    // Nothing about time in e.g. a vertical profile. A message is a text itself.
    if (!isTimeAxis.value || message.value) return undefined
    const period = configuredDomain() as [Date, Date] | undefined
    return {
      config: props.config,
      resources: props.series,
      levels: thresholds.levels.value,
      legendItems: legend.value.items,
      getLoadState,
      loadedPeriod: getLoadedPeriod(),
      view: domain.value ?? period,
      now: nowMinute.value,
      forecastLegend: props.forecastLegend,
      getDigits,
      hasTable: props.canShowTable,
    }
  },
  () => props.imageRuns ?? [],
)
/** Without a plot, after an error, there is no image but only a message */
const imageAttributes = computed(() =>
  plot.value
    ? {
        role: 'img',
        'aria-label': chartName.value || t('charts.displayType.chart'),
        'aria-describedby': inWords.value ? inWordsId : undefined,
        'aria-description': message.value?.text,
      }
    : {},
)
const isLegendOverlay = computed(
  () =>
    !message.value &&
    !['above chart', 'under chart'].includes(props.settings.legend.placement),
)
watch(
  () =>
    brushContainerHeight.value +
    (legendContainer.value && !isLegendOverlay.value
      ? legendContainerHeight.value
      : 0),
  (height) => emit('height-around-plot', height),
)
const runLabels = useRunLabels(plot, {
  config: () => props.config,
  series: () => props.series,
  marks: () => (props.verticalProfile ? [] : (props.runMarks ?? [])),
  hiddenSeries: () => hiddenSeries.value,
  now: () =>
    nowMinute.value === undefined
      ? undefined
      : { time: nowMinute.value, text: t('charts.now') },
  covers: () => [
    plotResetZoom.value?.$el as HTMLElement | undefined,
    isLegendOverlay.value ? legendContainer.value?.firstElementChild : null,
  ],
  levels: () => [thresholds.levels.value, thresholds.hiddenIds.value],
  enabled: () => isTimeAxis.value,
})
/** After zooming in, only the values in view are asked again */
function hasWholePeriod(now: number, end: number) {
  const period = props.loadStatus?.period
  if (!period) return true
  const [from, until] = period.map(Number)
  return from <= now && until >= end - 60_000
}
const { labels: highestLabels } = useHighestLabels(plot, {
  source: () => {
    const now = nowMinute.value
    if (!isGlance.value || now === undefined) return undefined
    const end = Number(configuredDomain()?.[1] ?? props.loadStatus?.period?.[1])
    return {
      config: props.config,
      resources: props.series,
      levels: thresholds.levels.value,
      legendItems: legend.value.items,
      getLoadState,
      isWhole: hasWholePeriod(now, end),
      end,
      now,
      runs: props.imageRuns,
      forecastLegend: props.forecastLegend,
      getDigits,
    }
  },
  marks: () => (props.runMarks ?? []).map(({ time }) => time.getTime()),
  covers: () => [
    cornerActions.value,
    plotResetZoom.value?.$el as HTMLElement | undefined,
    isLegendOverlay.value ? legendContainer.value?.firstElementChild : null,
  ],
})
/** By the id of a series in the chart: the color that its line has */
const lineColors = computed(
  () =>
    new Map(
      legend.value.items.flatMap(({ markIds, symbol }) => {
        const color = getSymbolColor(symbol)
        return color
          ? markIds.map((id) => [id.replace(/:\d+$/, ''), color] as const)
          : []
      }),
    ),
)
watch(runLabels.endLabels, (labels) => (endLabels.value = labels))
watch(runLabels.uprightLabels, (labels) => (uprightLabels.value = labels))
watch(
  runLabels.markers,
  (markers) => timeMarkersInteraction.update({ markers }),
  { immediate: true },
)
const getLegendRows = ({ items }: ChartLegendModel) =>
  getNumberOfLines(items.length, props.settings.legend)
const legendRows = computed(() => getLegendRows(legend.value))
const legendCornerWidth = computed(() =>
  props.settings.legend.placement === 'above chart' ? cornerWidth.value : 0,
)
const RESET_ZOOM_ROOM = 40
const LEGEND_GAP = 8
/** Now and T0 are in this row of the plot when a title is above it */
const TIME_LABEL_ROW = 18
/** The same all the time, so the legend does not jump while Now moves */
const legendTop = computed(() =>
  props.settings.legend.placement.includes('upper') &&
  hasTimeLabels.value &&
  !props.verticalProfile
    ? TIME_LABEL_ROW
    : LEGEND_GAP,
)
/** The height for a legend on the plot, clear of the button to reset the zoom */
const legendOverlayHeight = computed(
  () =>
    plotSize.value.height -
    legendTop.value -
    LEGEND_GAP -
    (showResetZoom.value ? RESET_ZOOM_ROOM : 0),
)
const legendListHeight = computed(() =>
  getOverlayLegendHeight(legend.value, density.value),
)
watch(
  [() => plotSize.value.height, legendListHeight],
  ([plotHeight, legendHeight]) => {
    if (plotHeight === 0) return
    coversLowPlot.value = isLegendTooHigh(
      legendHeight,
      plotHeight,
      coversLowPlot.value,
    )
  },
  { immediate: true },
)
const isLegendCollapsed = computed(
  () =>
    isLegendOverlay.value &&
    (legend.value.items.length > legendRows.value ||
      legendListHeight.value > legendOverlayHeight.value ||
      // The button is not lower than the row of one series
      (coversLowPlot.value && legend.value.items.length > 1)),
)
/** Said by the legend on the plot while a finger reads */
const isLegendCrowded = ref(false)
const legendOverlayStyle = computed<CSSProperties>(() => {
  const { left = 0, right = 0, top = 0, bottom = 0 } = margin.value
  const { placement } = props.settings.legend
  // The message is above the plot, and the legend lies over both
  const messageHeight = failedMessage.value ? failedMessageHeight.value : 0
  return {
    margin: `${messageHeight + top + legendTop.value}px ${right + LEGEND_GAP}px ${bottom + LEGEND_GAP}px ${left + LEGEND_GAP}px`,
    justifySelf: placement.includes('right') ? 'end' : 'start',
    alignSelf: placement.includes('lower') ? 'end' : 'start',
    // The values make it wider; then the names give way, not the plot
    ...(isReading.value &&
      !isLegendCrowded.value && {
        maxWidth: `calc(100% - ${left + right + 2 * LEGEND_GAP}px)`,
      }),
  }
})
useFittedAxisTitles(
  () => plot.value?.element,
  () => cornerActions.value,
)
const narrowPlot = () => (isNarrow.value ? plot.value?.element : undefined)
useWholeEdgeLabels(narrowPlot)
useTimeLabelsBesideCorner(narrowPlot, () => cornerActions.value)
useCoveredChosenTime(
  () => plot.value?.element,
  () => isReading.value,
)
useCoveredTimeLabels(
  () => plot.value?.element,
  () =>
    isLegendOverlay.value
      ? legendContainer.value?.firstElementChild
      : undefined,
  () => [legendOverlayStyle.value, legend.value, plotSize.value],
)
watch(
  [() => plotSize.value.height, labelCount],
  ([height, count]) => {
    if (height === 0) return
    isPlotCrowded.value = isCrowdedPlot(height, count, isPlotCrowded.value)
  },
  { immediate: true },
)
const hasAllSeriesInLegend = computed(() =>
  props.config.series.every(
    (item) =>
      item.visibleInLegend !== false ||
      item.visibleInPlot === false ||
      item.type === 'dummy',
  ),
)
// The values are at one place: in the legend when the plot is too small for the
// labels, else at the lines. A series that is not in the legend keeps its label.
// A legend that is only a button has them in its popover, which is still better
// than labels over each other.
const showLegendValues = computed(
  () =>
    (isPlotCrowded.value || (isPlotSmall.value && !isLegendCollapsed.value)) &&
    highlightMs.value !== undefined &&
    !message.value &&
    legendRows.value > 0 &&
    hasAllSeriesInLegend.value,
)
watch(
  showLegendValues,
  (inLegend) => crossSectionInteraction.update({ showLabels: !inLegend }),
  { immediate: true },
)

// Else nothing shows the values at the reading line of a finger
watch(
  () =>
    legendRows.value > 0 &&
    legend.value.items.length > 0 &&
    !isLegendCollapsed.value &&
    !isLegendCrowded.value &&
    hasAllSeriesInLegend.value,
  (hasValues) => tooltipInteraction.update({ pinned: !hasValues }),
  { immediate: true },
)
useTouchTooltip(chartContainer, plot, tooltipInteraction, {
  mousePosition: () => (props.verticalProfile ? 'top' : 'right'),
})

watch(
  [locale, getAxisTimeZone],
  ([nextLocale, timeZone]) => {
    chartGroup.v5?.timeScale.update({ locale: nextLocale, timeZone })
    chartGroup.v5?.elevationScale.update({ locale: nextLocale, timeZone })
    crossSectionInteraction.update({ formatEndedAt: createFormatEndedAt() })
  },
  { immediate: true },
)

watch(
  () => t('charts.now'),
  (text) => {
    currentTimeInteraction.update({ text })
  },
)

watch(
  () => systemTimeStore.systemTime,
  (nextTime) => {
    const clock = chartGroup.v5?.clock
    if (!clock || clock.destroyed) return
    const nextMs = nextTime.getTime()
    if (clock.time.get() !== nextMs) {
      clock.set(nextMs)
    }
  },
  { immediate: true },
)

watch(
  () => userSettings.scrollZoomMode,
  (wheel) => zoomInteraction.update({ wheel }),
)

watch(
  () => userSettings.scrollZoomModifierKey,
  (wheelModifier) => zoomInteraction.update({ wheelModifier }),
)

watch(
  () => userSettings.panModifierKey,
  (modifier) => {
    panInteraction.update({ modifier })
    zoomInteraction.update({ modifier: getDragZoomModifier() })
  },
)

watch(
  () => props.verticalProfile,
  (verticalProfile) => {
    initializeSharedScale()
    crosshairInteraction.update({ mode: verticalProfile ? 'y' : 'x' })
    panInteraction.update({ mode: verticalProfile ? 'y' : 'x' })
    crosshairInteraction.update({
      pointer: verticalProfile
        ? chartGroup.v5?.elevationPointer
        : chartGroup.v5?.pointer,
      labels: verticalProfile ? { y: 'y0' } : { x: 'x' },
    })
    tooltipInteraction.update({ axis: verticalProfile ? 'y' : 'x' })
  },
)

watch(isTimeAxis, () => tooltipInteraction.update(getTooltipOptions()))

watch(domain, (nextDomain) => {
  if (!isTimeAxis.value || !chartGroup.v5) return
  if (nextDomain) {
    updateTimeScaleDomain(chartGroup.v5.timeScale, nextDomain)
  } else {
    resetTimeScaleDomain(chartGroup.v5.timeScale)
  }
})

watch(() => props.config, initializeSharedScale)

watch(
  () => props.highlightTime,
  (highlightTime) => crossSectionInteraction.setValue(highlightTime?.getTime()),
)

// When the browser scrolls the page instead, the plot goes back to where it was.
// It does not say that as a change by the user, as it is none.
useEventListener(chartContainer, 'pointercancel', ({ pointerType }) => {
  const scale = chartGroup.v5?.timeScale
  if (pointerType !== 'touch' || !isTimeAxis.value || !scale) return
  const previous = scale.options.get().explicit.domain?.map(Number)
  if (!previous) {
    domain.value = undefined
  } else if (!isSameTimeRange(domain.value?.map(Number), previous)) {
    domain.value = [new Date(previous[0]), new Date(previous[1])]
  }
})

/** The period that is in view */
const isLongPeriod = computed(() => {
  const [start, end] = domain.value ?? configuredDomain() ?? []
  return Number(end) - Number(start) > LONG_PERIOD
})
const textContext = document.createElement('canvas').getContext('2d')

/** The width in the font that the plot has for the label of the chosen time */
function getTimeLabelWidth(text: string) {
  if (!textContext || !chartContainer.value) return 0
  const style = getComputedStyle(chartContainer.value)
  const get = (name: string) =>
    style.getPropertyValue(`--fews-chart-tooltip-${name}`).trim() ||
    style.getPropertyValue(`--fews-chart-${name}`).trim()
  textContext.font = `${get('font-size')} ${get('font-family') || style.fontFamily}`
  return textContext.measureText(text).width
}

// A new one for another width, as the plot only asks it when it draws
watch(
  [() => plotSize.value.width, isLongPeriod, locale, getAxisTimeZone],
  ([plotWidth, isLong, nextLocale, timeZone]) => {
    if (!isTimeAxis.value) return
    // As the plot writes it without a format of its own
    const full = new Intl.DateTimeFormat(nextLocale, {
      timeZone,
      dateStyle: 'medium',
      timeStyle: 'short',
    })
    crossSectionInteraction.update({
      format: createChosenTimeFormat({
        plotWidth,
        isLongPeriod: isLong,
        formatFull: (time) => full.format(time),
        formatShort: (time) => d(time, 'shortDateTime'),
        getTextWidth: getTimeLabelWidth,
      }),
    })
  },
  { immediate: true },
)

watch(
  plot,
  (currentPlot, _previousPlot, onCleanup) => {
    if (!currentPlot) return

    const controller = new AbortController()
    onCleanup(() => controller.abort())

    currentPlot.on(
      'domainchange',
      ({ scale, domain: nextDomain, source, explicit }) => {
        if (
          props.verticalProfile ||
          scale !== 'x' ||
          !USER_DOMAIN_SOURCES.has(source) ||
          typeof nextDomain[0] !== 'number' ||
          typeof nextDomain[1] !== 'number'
        ) {
          return
        }
        // A reset clears the zoom, so the chart follows the period again
        domain.value =
          source === 'reset' && !explicit
            ? undefined
            : [new Date(nextDomain[0]), new Date(nextDomain[1])]
      },
      { signal: controller.signal },
    )
    // A reset that does not change the visible domain, e.g. of a zoom to the
    // whole period, sends no domainchange. Only the user clears the explicit
    // domain while the chart is zoomed, as the app only does it without zoom.
    const sharedTimeScale = chartGroup.v5?.timeScale
    if (isTimeAxis.value && sharedTimeScale) {
      const stopWatchingReset = watchTimeScaleReset(sharedTimeScale, () => {
        domain.value = undefined
      })
      onCleanup(stopWatchingReset)
    }
    // The signal, as the layoutchange event can miss the first layout
    currentPlot.subscribe(
      currentPlot.regions,
      (regions) => {
        const size = currentPlot.size.get()
        plotSize.value = {
          width: regions.plot.width,
          height: regions.plot.height,
        }
        // Without a size it is not shown, e.g. next to a maximized chart
        if (regions.plot.height > 0 && regions.plot.width > 0) {
          isPlotSmall.value = isSmallPlot(regions.plot, isPlotSmall.value)
        }
        margin.value = {
          left: regions.plot.x,
          top: regions.plot.y,
          right: Math.max(0, size.width - regions.plot.x - regions.plot.width),
          bottom: Math.max(
            0,
            size.height - regions.plot.y - regions.plot.height,
          ),
        }
      },
      { signal: controller.signal },
    )
  },
  { immediate: true },
)

interface Isolation {
  /** The entry that is shown alone */
  id: string
  /** The ids of the series that were hidden before the first one */
  hiddenSeries: Set<string>
  hiddenThresholds: ReturnType<typeof thresholds.getHidden>
}
/** Until the user hides or shows something else, or the plot is another one */
let isolation: Isolation | undefined
watch([plot, () => props.config.id], () => (isolation = undefined))

function toggleLine(id: string) {
  isolation = undefined
  const { items } = legend.value
  const levels = findLegendLevels(items, id)
  if (levels) {
    thresholds.setHidden(levels, !levels.every(({ hidden }) => hidden))
    return
  }
  const item = items.find((candidate) => candidate.id === id)
  if (item) plot.value?.legend.setVisible(id, item.hidden, 'external')
}

/**
 * Shows only one entry, or only one of the thresholds next to the series. For
 * the entry that is already alone it shows what was there before.
 */
function isolateLine(id: string) {
  const model = plot.value?.legend
  if (!model) return
  const seriesEntries = model.entries
    .get()
    .filter((entry) => !isThresholdEntry(entry))
  if (isolation?.id === id) {
    const { hiddenSeries, hiddenThresholds } = isolation
    isolation = undefined
    thresholds.restoreHidden(hiddenThresholds)
    for (const entry of seriesEntries) {
      model.setVisible(entry.id, !hiddenSeries.has(entry.id), 'external')
    }
    return
  }
  // From one entry to another the way back is still to what was there first
  isolation = {
    hiddenSeries: new Set(
      seriesEntries
        .filter(({ visibility }) => visibility === 'hidden')
        .map((entry) => entry.id),
    ),
    hiddenThresholds: thresholds.getHidden(),
    ...isolation,
    id,
  }
  const levels = findLegendLevels(legend.value.items, id)
  thresholds.hideAll()
  if (!levels) {
    model.isolate(id, 'external')
    return
  }
  thresholds.setHidden(levels, false)
  if (!legend.value.items.some((item) => item.id === id)) return
  for (const entry of seriesEntries) {
    model.setVisible(entry.id, false, 'external')
  }
}

function getSvgElement() {
  return plot.value?.element ?? null
}

// Not of a chart with a message: it has nothing to show in an image
const image = useChartImage(
  () => (message.value ? undefined : plot.value),
  () => {
    const domain = plot.value?.scales.x?.scale.domain.get()
    const showsTime = isTimeAxis.value && !!domain
    return {
      config: props.config,
      series: props.series,
      title: props.imageTitle,
      runs: props.imageRuns,
      forecastLegend: props.forecastLegend,
      period: showsTime
        ? ([new Date(Number(domain[0])), new Date(Number(domain[1]))] as [
            Date,
            Date,
          ])
        : undefined,
      selectedTime: props.highlightTime,
      getValueText: (id) => getValueText(id, !showLegendValues.value),
      getThresholdItems,
      hasAxisTitles: props.settings.yAxis.yLabel,
      incomplete: partlyFailed.value,
    }
  },
)

/** The upper half of the value at the top of an axis, in the chart font */
const TICK_LABEL_ROOM = 9

// The buttons stand beside the plot. With a right value axis they are above its
// values, in the row of the axis titles or of a legend above the chart. In a
// narrow chart they are beside that legend too. Kept as it is while the plot
// cannot be drawn: another plot config would clear the error of the drawing,
// which hides the buttons, which would change the config again.
watch(
  () => {
    if (!props.imageActions || !image.available) return undefined
    const legendHeight =
      props.settings.legend.placement === 'above chart' && legendContainer.value
        ? legendContainerHeight.value
        : 0
    const isBesideLegend = isNarrow.value && !hasRightAxis.value
    const plotCornerWidth = isBesideLegend ? 0 : cornerWidth.value
    return isCornerInRow.value
      ? {
          width: plotCornerWidth,
          height: Math.max(
            0,
            cornerHeight.value + TICK_LABEL_ROOM - legendHeight,
          ),
        }
      : { width: plotCornerWidth, height: 0 }
  },
  (room) => {
    if (!room) return
    const { width, height } = cornerRoom.value ?? {}
    if (room.width !== width || room.height !== height) cornerRoom.value = room
  },
  { flush: 'post' },
)

function getImage() {
  return image
}

defineExpose({ getSvgElement, getImage })
</script>

<style>
/*
 * The number of series without a value is on a line of its own. The tooltip is
 * in the body, and has a style of its own when it hardly fits.
 */
.fews-chart-tooltip [data-tooltip-header] {
  white-space: pre-line !important;
}

/*
 * The edge that nobody sees is part of the size with which the tooltip is
 * placed, so on all sides it stays clear of the finger.
 */
.fews-chart-tooltip[data-touch] {
  border: 20px solid transparent;
  background-clip: padding-box;
  box-shadow: none !important;
  filter: drop-shadow(0 1px 3px rgb(0 0 0 / 35%));

  [data-tooltip-arrow] {
    display: none;
  }

  /* Always above or below the finger there, so the names get this room */
  @media (max-width: 600px) {
    border-inline-width: 0;
  }
}
</style>

<style scoped>
.chart-v5 {
  position: relative;
  flex: 1 1 80%;
  min-height: 160px;
  min-width: 0;
  max-height: max(50%, 275px);
  width: 100%;
}

@container (height >= 825px) {
  .chart-v5 {
    max-height: max(33.333%, 275px);
  }
}

.chart-v5.maximized {
  flex: 1 1 100%;
  max-height: none;
  max-width: none;
}

/*
 * A single chart fills its panel, but is not higher than it is wide, and never
 * lower than half of the panel or 400px. The width is that of the nearest
 * size container, so this needs no script and cannot cause a resize loop.
 */
.chart-v5:not(.maximized):not(.vertical-profile):only-child {
  max-height: max(50%, 400px, 100cqw);
}

/* A low chart without values has the height it needs. `:where`, so the rule
   for a low window below still wins. */
.chart-v5:not(.maximized):not(.vertical-profile):where(:not(.collapsed)):is(
    :nth-child(1):nth-last-child(2),
    :nth-child(2):nth-last-child(1)
  ) {
  max-height: 50%;
}

.chart-v5.vertical-profile {
  max-height: unset;
  max-width: 600px;
  flex: 1 1 80%;
  height: 100%;
}

/* A low chart leaves the room to the other charts */
.chart-v5.collapsed {
  flex: 0 1 auto;
  height: auto;
  /* Not squeezed below the message */
  min-height: auto;
  max-height: none;
}

:has(> .chart-v5.collapsed)
  > .chart-v5:not(.collapsed):not(.maximized):not(.vertical-profile) {
  max-height: max(50%, 400px, 100cqw);
}

/*
 * In a low window a chart fills the view, with the next one a scroll away: two
 * would both be too low to read. A chart with its legend on more rows can be
 * higher than the view.
 */
.chart-v5.low:not(.maximized):not(.collapsed):not(.vertical-profile) {
  flex: 0 0 auto;
  height: 100%;
  max-height: none;
}

.chart-v5.low {
  scroll-snap-align: start;
}

.chart-body {
  position: relative;
  display: flex;
  flex: 1 1 100%;
  flex-direction: column;
  min-height: 160px;
  min-width: 0;
}

.collapsed .chart-body {
  flex: 0 0 auto;
  height: 8rem;
  min-height: 0;
}

.collapsed .chart-body.with-message {
  height: auto;
}

/* Grows with its message, so that stays whole */
.collapsed .chart-body.with-overlay {
  height: auto;
  min-height: 8rem;
}

/* The plot lies under the message and takes the height of the body */
.with-overlay .chart-container {
  position: absolute;
  inset: 0;
}

.chart-no-values {
  position: relative;
  display: flex;
  flex: 1 0 auto;
  align-items: center;
  pointer-events: none;
}

.chart-no-values :deep(button) {
  pointer-events: auto;
  background-color: var(--canvas-fill);
}

/* Not crossed out by a threshold behind it */
.chart-no-values :deep(.chart-state-message > :not(button, div)) {
  background-color: var(--canvas-fill);
  box-shadow: 0 0 0 0.25rem var(--canvas-fill);
}

/* The message takes the place of the plot */
.with-message .chart-container {
  visibility: hidden;
}

.chart-message {
  position: absolute;
  /* Clear of the button to show only this chart */
  inset: 0.25rem 2.5rem;
  display: grid;
  place-items: center;
  overflow: auto;
  min-height: 4rem;
  padding: 0.5rem 1rem;
  border: 1px solid var(--ui-border);
  background-color: var(--canvas-fill);
}

.collapsed .chart-message {
  position: static;
  margin: 0.25rem 2.5rem;
}

.collapsed .with-message .chart-container {
  display: none;
}

.chart-reset-zoom {
  position: absolute;
  z-index: 1;
  background-color: var(--ui-surface);
}

.chart-legend-overlay {
  position: absolute;
  display: grid;
  width: 100%;
  height: 100%;
  pointer-events: none;
}

/* Only the room counts, whatever is in the legend until then */
.legend-with-room {
  position: relative;
}

.legend-with-room > :not([data-legend-room]) {
  position: absolute;
  inset: 0;
}

/* Of a whole legend the touch areas go on below it */
.legend-is-partial > :not([data-legend-room]) {
  overflow: hidden;
}

.chart-controls {
  z-index: 10;
  min-width: 0;
  pointer-events: auto;
}

.chart-container {
  --fews-chart-background: var(--canvas-fill);
  /* Hairline grid one step off the surface, like a divider. */
  --fews-chart-grid: var(--ui-border);
  --fews-chart-foreground: var(--ui-muted);
  --fews-chart-accent: var(--ui-primary);
  --fews-chart-time-marker-color: var(--ui-muted);
  --fews-chart-font-family: var(--font-family);
  --fews-chart-font-size: 14.4px;
  /* Now and T0, as on the time slider of the map */
  --fews-chart-time-label-font-size: 12px;
  flex: 1 1 100%;
  min-height: 0;
  min-width: 0;
  /* Clip the plot's pixel-sized SVG until it re-renders at the new size. */
  overflow: hidden;
}

/* The line that a finger leaves behind, next to that of the selected time */
.reading :deep([data-crosshair-axis]) {
  stroke: var(--ui-primary);
  stroke-dasharray: none;
  stroke-opacity: 1;
  stroke-width: 1.5;
}

.reading :deep([data-crosshair-label] rect) {
  stroke: var(--ui-primary);
  stroke-opacity: 1;
}

.brush-container {
  flex: 0 0 auto;
}

/* A column, which fits in the margin of the plot beside the data */
.chart-corner-actions {
  position: absolute;
  right: 0;
  top: 0;
  z-index: 11;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
}

/* One row above the values of a right value axis, or beside a low legend */
.chart-corner-actions.chart-corner-row {
  flex-direction: row-reverse;
  align-items: center;
}
</style>
