<template>
  <div
    class="chart-with-chips tw:flex tw:flex-col"
    :class="{
      'vertical-profile': verticalProfile,
      maximized: maximized,
      'default-plot-height': config.plotWeight === undefined,
    }"
    :style="getPlotContainerStyle()"
  >
    <div
      v-if="
        settings.legend.placement === 'above chart' ||
        settings.legend.placement === 'under chart'
      "
      ref="legendContainer"
    >
      <ChartLegend
        :tags="legendTags"
        :margin="margin"
        :settings="settings.legend"
        @toggle-line="toggleLine"
      />
    </div>
    <ChartLegendOverlay
      v-else
      :tags="legendTags"
      :margin="margin"
      :settings="settings.legend"
      @toggle-line="toggleLine"
    />
    <UiIconButton
      v-if="canMaximize"
      class="chart-maximize-btn"
      :icon="maximized ? 'mdi-arrow-collapse' : 'mdi-arrow-expand'"
      :label="
        maximized ? $t('common.restoreChart') : $t('common.maximizeChart')
      "
      @click="$emit('toggle-maximize')"
    />
    <div
      ref="chartContainer"
      class="chart-container"
      :style="getChartLayoutStyle()"
    ></div>
    <div ref="brushContainer" class="brush-container">
      <slot name="brush" :margin="margin" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { systemTimeAuthority } from '@/services/system-time'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import {
  ref,
  watch,
  onMounted,
  onBeforeUnmount,
  computed,
  nextTick,
  useTemplateRef,
  type CSSProperties,
} from 'vue'
import { useResizeObserver } from '@vueuse/core'
import {
  AlertLines,
  CrossSectionSelect,
  CurrentTime,
  DomainChangeEvent,
  isNumberDomain,
  Legend,
  ZoomHandler,
  toggleChartVisibility,
  CartesianAxes,
  MouseOver,
  MouseOverDirection,
  WheelMode,
  ZoomEvent,
  PanHandler,
} from '@deltares/fews-web-oc-charts'
import ChartLegend from '@/components/charts/ChartLegend.vue'
import ChartLegendOverlay from '@/components/charts/ChartLegendOverlay.vue'
import type {
  ChartMargin,
  ChartWheelMode,
  TimeSeriesChartExportOptions,
  TimeSeriesChartProps,
} from '@/lib/charts/types/TimeSeriesChartProps'
import { extent } from 'd3'
import {
  getHorizontalColorCodeTags,
  getSeriesTags,
  getThresholdTag,
  type Tag,
} from '@/lib/charts/tags'
import {
  getAxisOptions,
  getAxisTimeZone,
  setAxisDateFormat,
} from '@/lib/charts/v4/axisOptions'
import { useUserSettingsStore } from '@/stores/userSettings'
import {
  attachV4PanHandler,
  getV4ChartHandlers,
  updateV4PanModifierKey,
} from '@/services/useChartHandlers/v4'

import {
  clearChart,
  redraw,
  refreshChart,
} from '@/lib/charts/v4/timeSeriesChart'
import { getThresholdValues, isUniqueThreshold } from '@/lib/charts/thresholds'
import { toV4AlertLineOptions } from '@/lib/charts/v4/thresholds'
import type { ChartConfig } from '@/lib/charts/types/ChartConfig'
import { useSeriesUpdateChartData } from '@/services/useSeriesUpdateChartData'
import { useI18n } from 'vue-i18n'
import { useEnsembleChartConfig } from '@/services/useEnsembleChartConfig'
import { EnsembleMouseOver } from '@/lib/charts/ensembleMouseOver'

interface Props extends TimeSeriesChartProps {
  zoomHandler?: ZoomHandler
  panHandler?: PanHandler
}

const props = defineProps<Props>()
const chartConfig = useEnsembleChartConfig(
  () => props.config,
  () => props.series,
)
// The time range the user zoomed, panned or brushed to, or undefined to show
// the default range of the chart
const domain = defineModel<[Date, Date]>('domain')
const v4Handlers = computed(() => getV4ChartHandlers(props.group))
const zoomHandler = computed(
  () =>
    props.zoomHandler ??
    (props.verticalProfile
      ? v4Handlers.value?.sharedVerticalZoomHandler
      : v4Handlers.value?.sharedZoomHandler),
)
const userSettingsStore = useUserSettingsStore()
const emit = defineEmits<{
  'toggle-maximize': []
}>()
defineExpose({
  getSvgElement,
  exportImage,
})

const { locale, t } = useI18n()

// Follow the clock visitor's refresh and zoom cycle so the tint stays
// aligned with the time marker, even when now is outside the viewport.
class ForecastTime extends CurrentTime {
  override redraw() {
    const now = systemTimeAuthority.now()
    // The line of the library is otherwise at the time of this computer
    this.setDateTime(now)
    super.redraw()
    const { canvas, width, height, xScales } = this.axis
    const x = Math.max(0, Math.min(width, xScales[0](now)))
    const band = canvas.selectAll('rect.forecast-period').data([x])
    band.enter().insert('rect', '.grid').attr('class', 'forecast-period')
    canvas
      .select('rect.forecast-period')
      .attr('x', x)
      .attr('width', width - x)
      .attr('height', height)
  }
}

function toV4WheelMode(mode: ChartWheelMode): WheelMode {
  switch (mode) {
    case 'y':
      return WheelMode.Y
    case 'xy':
      return WheelMode.XY
    case 'none':
      return WheelMode.NONE
    default:
      return WheelMode.X
  }
}

let thresholdLinesVisitor!: AlertLines
let axis!: CartesianAxes
let zoom!: ZoomHandler

const margin = ref<ChartMargin>({})
const legendTags = ref<Tag[]>([])
const showThresholds = ref(true)
const chartContainer = useTemplateRef('chartContainer')
const legendContainer = useTemplateRef<HTMLDivElement>('legendContainer')
const brushContainer = useTemplateRef('brushContainer')
const legendContainerHeight = ref(0)
const brushContainerHeight = ref(0)
const axisTime = ref<CrossSectionSelect<Date>>()
let zoomedY = false

onMounted(() => {
  if (!chartContainer.value) return

  const axisOptions = getAxisOptions(chartConfig.value, props.settings, {
    isVerticalProfile: props.verticalProfile,
    locale: locale.value,
    timeZone: getAxisTimeZone(),
  })
  axis = new CartesianAxes(
    chartContainer.value,
    props.verticalProfile ? 800 : null,
    props.verticalProfile ? 1200 : null,
    axisOptions,
  )
  axis.addEventListener('update:x-domain', onUpdateXDomain)

  // Keep margin in sync with axis.margin
  axis.margin = new Proxy(axis.margin, {
    set: (target, property, value) => {
      const res = Reflect.set(target, property, value)
      margin.value = { ...target }
      return res
    },
  })
  margin.value = { ...axis.margin }

  const mouseOver = props.verticalProfile
    ? new MouseOver({ direction: MouseOverDirection.Vertical })
    : new EnsembleMouseOver(
        axis,
        () => chartConfig.value,
        () => props.series,
        (summary) =>
          t('ensembles.hoverSummary', {
            ...summary,
            unit: summary.unit ? ` ${summary.unit}` : '',
          }),
      )

  const wheelMode = toV4WheelMode(userSettingsStore.scrollZoomMode)
  const scrollModifierKey = userSettingsStore.scrollZoomModifierKey
  if (zoomHandler.value) {
    zoom = zoomHandler.value
    zoom.updateOptions({ wheelMode, scrollModifierKey })
  } else {
    zoom = new ZoomHandler(wheelMode, scrollModifierKey)
  }
  zoom.addEventListener('zoom', onZoom)
  zoom.addEventListener('reset-zoom', onResetZoom)

  const currentTime = new ForecastTime({ x: { axisIndex: 0 } })

  thresholdLinesVisitor = new AlertLines([])
  attachAxisVisitors(mouseOver, currentTime)
  resize()
  onValueChange()
})

// Resizes whenever the chart's own container changes size (e.g. maximize toggle, window resize, layout shifts)
useResizeObserver(chartContainer, () => resize())
useResizeObserver(
  legendContainer,
  ([entry]) => (legendContainerHeight.value = entry.contentRect.height),
)
useResizeObserver(
  brushContainer,
  ([entry]) => (brushContainerHeight.value = entry.contentRect.height),
)

watch([locale, getAxisTimeZone], ([locale, timeZone]) => {
  if (axis && !props.verticalProfile) setAxisDateFormat(axis, locale, timeZone)
})

watch(
  [
    () => userSettingsStore.scrollZoomMode,
    () => userSettingsStore.scrollZoomModifierKey,
  ],
  ([scrollZoomMode, scrollZoomModifierKey]) =>
    zoom?.updateOptions({
      wheelMode: toV4WheelMode(scrollZoomMode),
      scrollModifierKey: scrollZoomModifierKey,
    }),
)

watch(
  () => userSettingsStore.panModifierKey,
  (modifierKey) => {
    if (props.group && !props.panHandler && !props.verticalProfile) {
      updateV4PanModifierKey(props.group, modifierKey)
    }
  },
)

const xTicksDisplay = computed(() =>
  props.settings.xAxis.xTicks ? undefined : 'none',
)
const yTicksDisplay = computed(() =>
  props.settings.yAxis.yTicks ? undefined : 'none',
)

watch(
  () => props.highlightTime,
  (newValue) => {
    if (newValue !== undefined) onCrossValueChange(newValue)
  },
)

// Set while the chart changes its own view, which is not a user change
let isUpdatingView = false

function updateView(update: () => void): void {
  const wasUpdatingView = isUpdatingView
  isUpdatingView = true
  try {
    update()
  } finally {
    isUpdatingView = wasUpdatingView
  }
}

function onUpdateXDomain(event: DomainChangeEvent): void {
  if (isUpdatingView || isChartHidden()) return
  if (!event.fromZoomReset) {
    domain.value = event.new as [Date, Date]
    return
  }
  // A zoom reset shows the data extent; show the default range instead and
  // follow it again. Without a zoom the domain watcher does not run.
  if (domain.value) {
    domain.value = undefined
  } else {
    void nextTick(showDefaultView)
  }
}

/** Show the default range of the chart, e.g. after selecting another period */
function showDefaultView(): void {
  if (!axis) return
  // Take it from the config, as the axis options may still hold the previous one
  updateView(() => redraw(axis, chartConfig.value))
  onResetZoom()
}

function onCrossValueChange(value: Date) {
  if (axisTime.value) {
    axisTime.value.value = value
    axisTime.value.redraw()
  }
}

function onZoom(event: ZoomEvent) {
  zoomedY = zoomedY || event.mode === 'y' || event.mode === 'xy'
  resetAxes(!zoomedY)
}

function onResetZoom() {
  zoomedY = false
  resetAxes(true)
}

function isChartHidden(): boolean {
  return !chartContainer.value?.clientWidth
}

function getSeriesIds(config: ChartConfig | undefined): string {
  return JSON.stringify(config?.series.map((s) => s.id) ?? [])
}

function setThresholdLines() {
  const series = chartConfig.value.series
  thresholdLinesVisitor.options = []
  if (!series.some((s) => s.thresholds?.length)) {
    axis.options.y?.forEach((y) => delete y.defaultDomain)
    return { y: props.config.yAxis }
  }

  const yDomains = props.config.yAxis?.map((y) => y.defaultDomain)

  if (showThresholds.value) {
    thresholdLinesVisitor.options = toV4AlertLineOptions(
      series.flatMap((s) => s.thresholds ?? []).filter(isUniqueThreshold),
    )

    const axisIndexMap = new Map<number, number[]>()

    series
      .filter((s) => s.thresholds?.length)
      .forEach((s) => {
        // Is the same for all thresholds in a series
        const yAxisIndex = s.thresholds![0].yAxisIndex

        const values = getThresholdValues(
          s.thresholds ?? [],
          s.thresholdAxisScaling,
        )

        const list = axisIndexMap.get(yAxisIndex) ?? []
        list.push(...values)
        axisIndexMap.set(yAxisIndex, list)
      })

    const config = [{}, {}]
    for (const [yAxisIndex, values] of axisIndexMap.entries()) {
      const yDomain = yDomains?.[yAxisIndex]
      const domain =
        yDomain && isNumberDomain(yDomain)
          ? extent([...yDomain, ...values])
          : extent(values)
      if (isNumberDomain(domain)) {
        config[yAxisIndex] = { defaultDomain: domain, nice: true }
      }
    }
    return { y: config }
  } else {
    thresholdLinesVisitor.options = []
    // FIXME: fix setOptions to make it possible to delete settings like defaultDomain without having to reset the entire axis options
    axis.options.y?.forEach((y) => delete y.defaultDomain)
    return { y: props.config.yAxis }
  }
}

function setTags() {
  const series = chartConfig.value.series
  const isHorizontalColorCode = series.some(
    (s) => s.type === 'horizontalColorCode',
  )
  if (isHorizontalColorCode) {
    legendTags.value = getHorizontalColorCodeTags(series)
  } else {
    legendTags.value = getSeriesTags(
      (id) => {
        const chart = axis.charts.find((chart) => chart.id === id)
        return chart?.drawLegendSymbol(undefined, true) ?? undefined
      },
      series,
      props.forecastLegend,
    )
    const thresholdTag = getThresholdTag(props.config)
    if (thresholdTag) legendTags.value.push(thresholdTag)
  }
}

const toggleLine = (tag: Tag) => {
  if (tag.id === 'Thresholds') {
    showThresholds.value = !tag.disabled
    const zoomOptions = setThresholdLines()
    if (zoomOptions === undefined) return
    axis.setOptions(zoomOptions)
    axis.redraw({ y: { autoScale: !zoomedY } })
  } else {
    tag.seriesIds?.forEach((id) => toggleChartVisibility(axis, id))
    axis.redraw({ y: { autoScale: !zoomedY } })
  }
}

// The svg has a fixed pixel width/height (set by axis.resize()), so while a resize is in
// flight it still occupies its old size and can skew the surrounding flex layout (e.g. when
// siblings are toggling visibility). Take it out of flow (rather than hiding it, which would
// flash) so the container is sized by pure flexbox rules, then resize once that has settled.
const resize = () => {
  const svgNode = axis?.svg.node()
  svgNode?.style.setProperty('position', 'absolute')
  requestAnimationFrame(() => {
    axis?.resize()
    svgNode?.style.removeProperty('position')
  })
}

function isAllDataLoaded() {
  return chartConfig.value.series.every((s) =>
    s.dataResources.every((id) => props.series[id] !== undefined),
  )
}

const onValueChange = (previousConfig?: ChartConfig) => {
  // A rebuild, e.g. when a running period moves with the system time, keeps
  // the zoom. A y-zoom only applies to the same series.
  zoomedY =
    zoomedY &&
    (previousConfig === undefined ||
      getSeriesIds(previousConfig) === getSeriesIds(chartConfig.value))
  const yDomains = zoomedY ? axis.yScalesDomains.map((d) => [...d]) : undefined

  clearChart(axis)

  refreshChart(axis, chartConfig.value, props.series)
  const zoomOptions = setThresholdLines()
  if (zoomOptions) {
    axis.setOptions(zoomOptions)
  }
  // Delay automatic margin calculation until thresholds and all series data are present
  axis.options.automargin = isAllDataLoaded()
  updateView(() =>
    redraw(axis, chartConfig.value, { xDomain: domain.value, yDomains }),
  )
  resetAxes(false)
  setTags()
}

const beforeDestroy = () => {
  zoom?.removeEventListener('zoom', onZoom)
  zoom?.removeEventListener('reset-zoom', onResetZoom)
}

watch(domain, (newDomain) => {
  if (!axis) return
  if (!newDomain) {
    showDefaultView()
    return
  }
  updateView(() => axis.redraw({ x: { domain: newDomain } }))
  resetAxes(!zoomedY)
})

const { resetAxes } = useSeriesUpdateChartData(
  () => props.series,
  chartConfig,
  () => axis,
  updateView,
)

watch(chartConfig, (_newConfig, previousConfig) => {
  if (!axis) return
  onValueChange(previousConfig)
})

// KeepAlive can reuse this component for a subplot whose requests changed;
// when the config update ran before the new data resources had arrived,
// re-run the full refresh once they become available.
watch(
  () => props.series,
  () => {
    if (!axis) return
    const hasUncreatedChart = chartConfig.value.series.some(
      (s) =>
        s.visibleInPlot &&
        s.type !== 'dummy' &&
        s.dataResources.every((id) => props.series[id] !== undefined) &&
        !axis.charts.some((c) => c.id === s.id),
    )
    if (hasUncreatedChart || (!axis.options.automargin && isAllDataLoaded()))
      onValueChange()
  },
)

onBeforeUnmount(() => {
  beforeDestroy()
})

function getSvgElement() {
  return axis.svg.node()
}

function exportImage({ legend, container }: TimeSeriesChartExportOptions) {
  const visitor = new Legend(
    legend.map(({ selector, label }) => ({ selector, label })),
    container,
  )
  axis?.accept(visitor)
  return container.querySelector('svg') ?? undefined
}

const plotWeight = computed(() => {
  return props.config.plotWeight
})

function attachAxisVisitors(mouseOver: MouseOver, currentTime: CurrentTime) {
  if (props.highlightTime !== undefined) {
    axisTime.value = new CrossSectionSelect(
      props.highlightTime,
      onCrossValueChange,
      { x: { axisIndex: 0 }, draggable: false },
      [],
    )
    axis.accept(axisTime.value)
  }

  if (props.panHandler) {
    axis.accept(props.panHandler)
  } else if (props.group && !props.verticalProfile) {
    attachV4PanHandler(props.group, axis, userSettingsStore.panModifierKey)
  }

  axis.accept(thresholdLinesVisitor)
  axis.accept(zoom)
  axis.accept(mouseOver)
  axis.accept(currentTime)
}

function getPlotContainerStyle(): CSSProperties {
  if (plotWeight.value === undefined) {
    return {
      flexDirection: props.settings.legend.placement.includes('under')
        ? 'column-reverse'
        : 'column',
    }
  }
  const plotContainerBasis = getPlotContainerBasis()
  return {
    flexDirection: props.settings.legend.placement.includes('under')
      ? 'column-reverse'
      : 'column',
    flexBasis: `${plotContainerBasis}px`,
    flexGrow: plotWeight.value,
    minHeight: `${plotContainerBasis + Math.max(plotWeight.value, 80)}px`,
    flexShrink: 0,
  }
}

function getPlotContainerBasis() {
  const top = margin.value.top ?? 0
  const bottom = margin.value.bottom ?? 0
  return top + bottom + brushContainerHeight.value + legendContainerHeight.value
}

function getChartLayoutStyle() {
  const grow = plotWeight.value
  if (grow === undefined) {
    return {
      flex: '1 1 100%',
    }
  }
  const flexbasis = 25 + 40 // axis.top + axis.bottom
  return {
    flex: `${grow} 0 ${flexbasis}px`,
  }
}
</script>

<style scoped>
.chart-container {
  display: flex;
  position: relative;
  flex: 1 1 100%;
  width: 100%;
  fill: currentColor;
  margin: 0px auto;
  overflow: hidden;
}

.chart-container.hidden > svg {
  display: none;
}

.chart-container.fullscreen {
  max-height: none;
}

.chart-with-chips {
  --plot-height: max(50%, 275px);
  display: flex;
  position: relative;
  flex: 1 1 80%;
  width: 100%;
}

.chart-with-chips.default-plot-height:not(.vertical-profile):not(.maximized) {
  min-height: var(--plot-height);
  max-height: var(--plot-height);
}

@container (height >= 825px) {
  .chart-with-chips {
    --plot-height: max(33.333%, 275px);
  }
}

.chart-with-chips.maximized {
  flex: 1 1 100%;
  max-height: none;
  max-width: none;
}

/*
 * A single chart fills its panel, but is not higher than it is wide, and never
 * lower than half of the panel or 400px
 */
.chart-with-chips:only-child {
  --plot-height: max(50%, 400px, min(100%, 100cqw));
}

.chart-with-chips:first-child:nth-last-child(2),
.chart-with-chips:nth-child(2):last-child {
  --plot-height: 50%;
}

.chart-maximize-btn {
  position: absolute;
  top: 0px;
  right: 0px;
  width: 32px;
  height: 32px;
  transition: opacity 0.15s;
  z-index: 100;
}

/* Only hidden until hover where there is hover; always shown on touch */
@media (hover: hover) {
  .chart-maximize-btn:not(:focus-visible) {
    opacity: 0;
  }

  .chart-with-chips:hover .chart-maximize-btn {
    opacity: 1;
  }
}

.chart-with-chips.vertical-profile {
  max-height: unset;
  max-width: 600px;
  flex: 1 1 80%;
  height: 100%;
}

:deep([class*='y-axis-'] > .tick) {
  display: v-bind(yTicksDisplay);
}

:deep([class*='x-axis-']) {
  display: v-bind(xTicksDisplay);
}
</style>
