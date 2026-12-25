<template>
  <AnalysisChartCard
    :chart="chart"
    v-bind="$attrs"
    @edit="editing = true"
    @save-as-image="downloadChartImage"
  >
    <div class="plot-chart-container">
      <TimeSeriesChartSwitch
        v-model:domain="visibleDomain"
        :config
        :series
        :group
        :settings="settings.charts.timeSeriesChart"
        :forecast-legend="chart.forecastLegend"
      >
        <template #brush="{ margin }">
          <slot name="brush" :margin />
        </template>
      </TimeSeriesChartSwitch>
      <div v-if="$slots.overlay" class="chart-overlay">
        <slot name="overlay" />
      </div>
    </div>
    <!-- Used to render the chart for downloading as image. -->
    <!-- This is done to have the same chart size across different devices. -->
    <div v-if="renderingChart" class="render-chart-container">
      <div ref="render-chart-legend" />
      <TimeSeriesChartSwitch
        ref="render-chart"
        class="render-chart"
        :config="renderConfig"
        :series
        :settings="settings.charts.timeSeriesChart"
      />
    </div>
    <AnalysisChartEdit v-model="editing" :chart v-bind="$attrs" />
  </AnalysisChartCard>
</template>

<script setup lang="ts">
import AnalysisChartCard from '@/components/analysis/AnalysisChartCard.vue'
import AnalysisChartEdit from '@/components/analysis/AnalysisChartEdit.vue'
import TimeSeriesChartSwitch from '@/components/charts/TimeSeriesChartSwitch.vue'
import type { PlotChart } from '@/lib/analysis'
import type { ChartConfig } from '@/lib/charts/types/ChartConfig'
import type { Series } from '@/lib/timeseries/timeSeries'
import type { ComponentSettings } from '@/lib/topology/componentSettings'
import {
  combineSvgParts,
  convertSvgElementToImage,
  createExportableSvgElement,
} from '@/lib/svg'
import { downloadImageAsPng } from '@/lib/download'
import { computed, nextTick, ref, useTemplateRef } from 'vue'
import { useConfigStore } from '@/stores/config'
import { toSnakeCase } from '@/lib/utils/toSnakeCase'
import { fetchAndInlineCssAndFonts } from '@/lib/css'
import { getSeriesByLegend } from '@/lib/legend'
import { getSubplotWithDomain } from '@/lib/display'
import type {
  ChartGroup,
  TimeSeriesChartExpose,
} from '@/lib/charts/types/TimeSeriesChartProps'

interface Props {
  chart: PlotChart
  series: Record<string, Series>
  group?: ChartGroup
  settings: ComponentSettings
  config: ChartConfig
  startTime?: Date
  endTime?: Date
}

const props = defineProps<Props>()
const chartRef = useTemplateRef<TimeSeriesChartExpose>('render-chart')
const legendRef = useTemplateRef('render-chart-legend')
const configStore = useConfigStore()

const renderingChart = ref(false)
const editing = ref(false)
const visibleDomain = defineModel<[Date, Date]>('domain')

const renderConfig = computed(() =>
  getSubplotWithDomain(props.config, visibleDomain.value),
)

async function downloadChartImage() {
  renderingChart.value = true

  let exportSvg: Awaited<ReturnType<typeof renderExportSvg>>
  try {
    exportSvg = await renderExportSvg()
  } finally {
    renderingChart.value = false
  }
  if (!exportSvg) return

  // Convert SVG to bitmap, then download it as PNG.
  const targetSize: [number, number] = [1920, 1080]
  const image = await convertSvgElementToImage(exportSvg, targetSize)

  await downloadImageAsPng(image, `${toSnakeCase(props.chart.title)}.png`)
}

/** Draws the hidden chart, and returns nothing when it cannot be exported */
async function renderExportSvg() {
  // Wait two ticks to ensure the chart is rendered before we start downloading.
  // For some reason one tick is not enough sometimes.
  await nextTick()
  await nextTick()

  if (!chartRef.value) return
  if (!legendRef.value) return

  const chartSvg = chartRef.value.getSvgElement()
  if (!chartSvg) return

  const seriesByLegend = getSeriesByLegend(props.config.series)
  // In case of multiple series with the same label, we only show the
  // legend for the first series.
  const series = Object.values(seriesByLegend).map((s) => s[0])

  const legendSvg = chartRef.value.exportImage({
    legend: series.map((s) => ({
      selector: s.id,
      label: s.name,
    })),
    container: legendRef.value,
  })
  if (!legendSvg) return

  const legendSvgWithFont = createExportableSvgElement(
    legendSvg,
    `.legend-entry text {font-family: var(--font-family); font-size: 0.875rem;}`,
  )

  const parts = [legendSvgWithFont, chartSvg]

  const svg = combineSvgParts(parts)

  const styleSheet = await configStore.getCustomStyleSheet()
  const css = await fetchAndInlineCssAndFonts(styleSheet)

  // Create exportable SVG element with embedded style sheet.
  return createExportableSvgElement(svg, css)
}
</script>

<style scoped>
.plot-chart-container {
  position: relative;
}

.chart-overlay {
  position: absolute;
  inset: 0;
  z-index: 20;
  pointer-events: none;
  display: grid;
  place-items: center;
}

.chart-overlay :deep(> *) {
  pointer-events: auto;
}

.render-chart-container {
  visibility: hidden;
  position: fixed;
}

.render-chart {
  width: 700px;
  height: 400px;
}
</style>
