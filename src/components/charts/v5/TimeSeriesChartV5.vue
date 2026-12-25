<template>
  <div
    class="chart-v5 tw:flex tw:flex-col"
    :class="{
      'vertical-profile': verticalProfile,
      maximized,
    }"
    :style="chartLayoutStyle"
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
      class="chart-maximize-btn"
      :icon="maximized ? 'mdi-arrow-collapse' : 'mdi-arrow-expand'"
      :label="
        maximized ? $t('common.restoreChart') : $t('common.maximizeChart')
      "
      @click="emit('toggle-maximize')"
    />
    <div
      v-show="!plotError"
      ref="chartContainer"
      class="chart-container"
      :style="chartContainerStyle"
    ></div>
    <div v-if="plotError" class="chart-error" :style="chartContainerStyle">
      <UiAlert
        type="warning"
        variant="tonal"
        :text="$t('common.chartUnavailable')"
      />
    </div>
    <div ref="brushContainer" class="brush-container">
      <slot name="brush" :margin />
    </div>
  </div>
</template>

<script setup lang="ts">
import UiAlert from '@/components/ui/alert/UiAlert.vue'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import { getAxisTimeZone } from '@/lib/charts/timeZone'
import { useDisplayDateFormat } from '@/services/useDisplayDateFormat'
import { computed, ref, useTemplateRef, watch, type CSSProperties } from 'vue'
import { useResizeObserver } from '@vueuse/core'
import { useI18n } from 'vue-i18n'
import {
  ModifierKey,
  handleCache,
  type DomainChangeSource,
  type LayoutChangeDetail,
  type TimeMarker,
  crosshair,
  crossSectionSelect,
  currentTime,
  pan,
  timeMarkers,
  tooltip,
  zoom,
} from '@deltares/fews-web-oc-charts'
import ChartLegend from '@/components/charts/ChartLegend.vue'
import ChartLegendOverlay from '@/components/charts/ChartLegendOverlay.vue'
import type { Tag } from '@/lib/charts/tags'
import { formatCrossSectionEndedAt } from '@/lib/charts/v5/formatEndedAt'
import { hasTimeInPeriod } from '@/lib/charts/v5/hasTimeInPeriod'
import { getV5LegendTags } from '@/lib/charts/v5/legend'
import type {
  TimeSeriesChartExportOptions,
  TimeSeriesChartProps,
  ChartMargin,
} from '@/lib/charts/types/TimeSeriesChartProps'
import { toPlotConfig } from '@/lib/charts/v5/toPlotConfig'
import { usePlot } from '@/lib/charts/v5/usePlot'
import { useSeriesStores } from '@/lib/charts/v5/useSeriesStores'
import { systemTimeAuthority } from '@/services/system-time'
import { useSystemTimeStore } from '@/stores/systemTime'
import { useUserSettingsStore } from '@/stores/userSettings'
import { useTheme } from '@/services/useTheme'
import { useChartHandlers } from '@/services/useChartHandlers'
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
}>()
const domain = defineModel<[Date, Date]>('domain')
const chartGroup = props.group ?? useChartHandlers()
const chartContainer = useTemplateRef<HTMLElement>('chartContainer')
const legendContainer = useTemplateRef<HTMLElement>('legendContainer')
const brushContainer = useTemplateRef<HTMLElement>('brushContainer')
const legendContainerHeight = ref(0)
const brushContainerHeight = ref(0)
useResizeObserver(
  legendContainer,
  ([entry]) => (legendContainerHeight.value = entry.contentRect.height),
)
useResizeObserver(
  brushContainer,
  ([entry]) => (brushContainerHeight.value = entry.contentRect.height),
)
const userSettings = useUserSettingsStore()
const systemTimeStore = useSystemTimeStore()
const { t, locale } = useI18n()
const { d } = useDisplayDateFormat()
const margin = ref<ChartMargin>({})
const legendTags = ref<Tag[]>([])

function configuredDomain(): [Date, Date] | [number, number] | undefined {
  const axis = props.config.xAxis?.find((candidate) =>
    ['bottom', 'top'].includes(candidate.position ?? 'bottom'),
  )
  const values = axis?.domain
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
  } else {
    initializeV5TimeScale(
      chartGroup.v5,
      'timeScale',
      configuredDomain() ?? domain.value,
    )
  }
}

initializeSharedScale()
if (!props.verticalProfile && chartGroup.v5) {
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
function getTimeMarkers(): TimeMarker[] {
  if (props.verticalProfile || !props.runMarks?.length) return []
  return props.runMarks.map((mark) => ({
    id: mark.id,
    time: mark.time.getTime(),
    label: mark.label,
  }))
}

function createFormatEndedAt() {
  return (endedAt: number) =>
    formatCrossSectionEndedAt(endedAt, crossSectionInteraction.value.get(), d)
}

const currentTimeInteraction = currentTime({
  x: 'x',
  clock: chartGroup.v5?.clock,
  text: t('charts.now'),
  label: 'none',
  futureTint: true,
})
const timeMarkersInteraction = timeMarkers({
  x: 'x',
  markers: getTimeMarkers(),
})
const crossSectionInteraction = crossSectionSelect(
  props.highlightTime?.getTime() ?? 0,
  undefined,
  {
    x: 'x',
    marks: props.highlightTime ? 'all' : 'none',
    draggable: false,
    missing: 'ended',
    labelColor: 'neutral',
    formatEndedAt: createFormatEndedAt(),
  },
)
const tooltipInteraction = tooltip({
  axis: props.verticalProfile ? 'y' : 'x',
  position: props.verticalProfile ? 'top' : 'right',
  crosshair: crosshairInteraction,
  formatValue: (value, context) =>
    !props.verticalProfile && context.axis === 'x' && typeof value === 'number'
      ? d(value, 'dateTimeSeconds')
      : context.defaultText,
  formatUnit: ({ axis, mark }) => {
    const valueAxis = props.verticalProfile ? 'x' : 'y'
    return axis === valueAxis ? getUnitForMark(mark.id) : ''
  },
})
const baseInteractions = [
  zoomInteraction,
  panInteraction,
  crosshairInteraction,
  tooltipInteraction,
  crossSectionInteraction,
]
const timeInteractions = [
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
  if (props.verticalProfile) return baseInteractions
  return systemTimeStore.hasServerTime
    ? timeInteractionsWithNow
    : timeInteractions
}

function getDragZoomModifier(): ModifierKey {
  return userSettings.panModifierKey === ModifierKey.None
    ? ModifierKey.Shift
    : ModifierKey.None
}

const plotWeight = computed(() => props.config.plotWeight)

const chartLayoutStyle = computed<CSSProperties>(() => {
  const flexDirection = props.settings.legend.placement.includes('under')
    ? 'column-reverse'
    : 'column'
  if (plotWeight.value === undefined) return { flexDirection }

  const top = margin.value.top ?? 0
  const bottom = margin.value.bottom ?? 0
  const basis =
    top + bottom + brushContainerHeight.value + legendContainerHeight.value
  return {
    flexDirection,
    flexBasis: `${basis}px`,
    flexGrow: plotWeight.value,
    flexShrink: 0,
    minHeight: `${basis + Math.max(plotWeight.value, 80)}px`,
  }
})

const chartContainerStyle = computed<CSSProperties>(() => {
  if (plotWeight.value === undefined) return {}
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
      crosshair: crosshairInteraction,
      handles,
      sharedTimeScale: chartGroup.v5?.timeScale,
      sharedElevationScale: chartGroup.v5?.elevationScale,
      align: props.verticalProfile ? undefined : chartGroup.v5?.align,
    },
    props.series,
  )
}
const { plot, error: plotError } = usePlot(chartContainer, getPlotConfig)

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

watch([() => props.runMarks, () => props.verticalProfile], () => {
  timeMarkersInteraction.update({ markers: getTimeMarkers() })
})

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
    tooltipInteraction.update({
      axis: verticalProfile ? 'y' : 'x',
      position: verticalProfile ? 'top' : 'right',
    })
  },
)

watch(domain, (nextDomain) => {
  if (props.verticalProfile || !chartGroup.v5) return
  if (nextDomain) {
    updateTimeScaleDomain(chartGroup.v5.timeScale, nextDomain)
  } else {
    resetTimeScaleDomain(chartGroup.v5.timeScale)
  }
})

watch(() => props.config, initializeSharedScale)

watch(
  () => props.highlightTime,
  (highlightTime) => {
    crossSectionInteraction.update({
      marks: highlightTime ? 'all' : 'none',
    })
    if (highlightTime) {
      crossSectionInteraction.setValue(highlightTime.getTime())
    }
  },
  { immediate: true },
)

watch(
  plot,
  (currentPlot, _previousPlot, onCleanup) => {
    if (!currentPlot) {
      legendTags.value = []
      return
    }

    const controller = new AbortController()
    onCleanup(() => controller.abort())

    const updateLegend = (entries = currentPlot.legend.entries.get()) => {
      legendTags.value = getV5LegendTags(entries, props.forecastLegend)
    }

    updateLegend()
    currentPlot.on('legendchange', ({ entries }) => updateLegend(entries), {
      signal: controller.signal,
    })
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
    if (!props.verticalProfile && sharedTimeScale) {
      const stopWatchingReset = watchTimeScaleReset(sharedTimeScale, () => {
        domain.value = undefined
      })
      onCleanup(stopWatchingReset)
    }
    const updateMargin = ({ size, regions }: LayoutChangeDetail) => {
      margin.value = {
        left: regions.plot.x,
        top: regions.plot.y,
        right: Math.max(0, size.width - regions.plot.x - regions.plot.width),
        bottom: Math.max(0, size.height - regions.plot.y - regions.plot.height),
      }
    }
    updateMargin({
      size: currentPlot.size.get(),
      regions: currentPlot.regions.get(),
      previous: undefined,
    })
    currentPlot.on('layoutchange', updateMargin, {
      signal: controller.signal,
    })
  },
  { immediate: true },
)

watch(
  () => props.forecastLegend,
  () => {
    if (plot.value) {
      legendTags.value = getV5LegendTags(
        plot.value.legend.entries.get(),
        props.forecastLegend,
      )
    }
  },
)

function getUnitForMark(markId: string | undefined) {
  if (!markId) return ''

  for (const [index, item] of props.config.series.entries()) {
    const markIdPrefix = `${index}:${item.id}`
    const resourceIndex =
      markId === markIdPrefix
        ? 0
        : item.dataResources.findIndex(
            (_, resourceIndex) => markId === `${markIdPrefix}:${resourceIndex}`,
          )
    if (resourceIndex === -1) continue

    const resourceId = item.dataResources[resourceIndex]
    const resource =
      props.series[resourceId] ??
      Object.values(props.series).find(
        (candidate) => candidate.ensemble?.requestKey === resourceId,
      )
    return item.unit || resource?.header.unit || ''
  }

  return ''
}

function toggleLine(tag: Tag, event: MouseEvent | KeyboardEvent) {
  if (!tag.interactive || !plot.value) return

  if (event.altKey) {
    plot.value.legend.isolate(tag.id, 'external')
  } else {
    plot.value.legend.setVisible(tag.id, !tag.disabled, 'external')
  }
}

function getSvgElement() {
  return plot.value?.element ?? null
}

function exportImage(_options: TimeSeriesChartExportOptions) {
  return undefined
}

defineExpose({ getSvgElement, exportImage })
</script>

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

.chart-v5:not(.maximized):not(.vertical-profile):only-child {
  max-height: max(50%, 400px);
}

.chart-v5:not(.maximized):not(.vertical-profile):is(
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

.chart-container {
  --fews-chart-background: var(--canvas-fill);
  /* Hairline grid one step off the surface, like a divider. */
  --fews-chart-grid: var(--ui-border);
  --fews-chart-foreground: var(--ui-muted);
  --fews-chart-accent: var(--ui-primary);
  --fews-chart-time-marker-color: var(--ui-on-surface);
  --fews-chart-font-family: var(--font-family);
  --fews-chart-font-size: 14.4px;
  flex: 1 1 100%;
  min-height: 160px;
  min-width: 0;
  /* Clip the plot's pixel-sized SVG until it re-renders at the new size. */
  overflow: hidden;
}

.chart-error {
  display: flex;
  flex: 1 1 100%;
  align-items: center;
  justify-content: center;
  min-height: 160px;
  min-width: 0;
}

.brush-container {
  flex: 0 0 auto;
}

.chart-maximize-btn {
  position: absolute;
  right: 0;
  top: 0;
  z-index: 1;
}
</style>
