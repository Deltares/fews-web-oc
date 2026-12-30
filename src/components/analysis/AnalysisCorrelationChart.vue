<template>
  <AnalysisPlotChart
    :chart
    :config
    :series
    :settings
    :notice
    v-bind="$attrs"
    @download="downloadChart"
    @remove="emit('remove')"
  />

  <TimeSeriesFileDownloadComponent
    v-model="showDownloadDialog"
    :filter
    :startTime
    :endTime
  />
</template>

<script setup lang="ts">
import AnalysisPlotChart from '@/components/analysis/AnalysisPlotChart.vue'
import TimeSeriesFileDownloadComponent from '@/components/download/TimeSeriesFileDownloadComponent.vue'
import type { CorrelationChart } from '@/lib/analysis'
import type { ComponentSettings } from '@/lib/topology/componentSettings'
import { useCorrelationChartData } from '@/services/useCorrelationChartData'
import { timeSeriesDisplayToChartConfig } from '@/lib/charts/timeSeriesDisplayToChartConfig'
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { ChartNotice } from '@/lib/charts/types/TimeSeriesChartProps'
import { formatPeriodEnds } from '@/lib/charts/formatPeriod'
import { convertJSDateToFewsPiParameter } from '@/lib/date'
import {
  CORRELATION_LEGEND,
  CORRELATION_LINE_ID,
} from '@/lib/analysis/correlation'

interface Props {
  chart: CorrelationChart
  settings: ComponentSettings
  startTime: Date
  endTime: Date
}

const props = defineProps<Props>()
const emit = defineEmits<{ remove: [] }>()

const showDownloadDialog = ref(false)

const filter = computed(() => ({
  ...props.chart.filter,
  startTime: convertJSDateToFewsPiParameter(props.startTime),
  endTime: convertJSDateToFewsPiParameter(props.endTime),
}))

const {
  series,
  description,
  rSquared,
  hasRegressionFit,
  errorState,
  isLoading,
  reload,
} = useCorrelationChartData(filter)

const { t } = useI18n()

// Kept while loading, so the message does not make way for an empty plot
const notice = computed<ChartNotice | undefined>((previous) => {
  if (isLoading.value) return previous && { ...previous, loading: true }
  const state = errorState.value
  if (!state) return
  if (state.type === 'error') {
    return { type: 'error', text: t('charts.loadFailed'), retry: reload }
  }
  const { xAxis, items } = props.chart.subplot
  return {
    type: 'info',
    text: t('analysis.correlation.notEnoughData', {
      y: items[0]?.yAxis?.axisLabel,
      x: xAxis?.axisLabel,
      ...formatPeriodEnds(new Date(props.startTime), new Date(props.endTime)),
    }),
    // The reason as FEWS gives it
    detail: state.message,
  }
})

function describeFit() {
  const unknown = t('analysis.correlation.unknown')
  return {
    description: description.value ?? unknown,
    rSquared: rSquared.value?.toFixed(3) ?? unknown,
  }
}

function fillFit(name: string) {
  const fit = describeFit()
  return name
    .replace('{description}', fit.description)
    .replace('{rSquared}', fit.rSquared)
}

const chartConfig = computed(() =>
  timeSeriesDisplayToChartConfig(props.chart.subplot),
)

const config = computed(() => {
  const series = chartConfig.value.series
    .filter((s) => hasRegressionFit.value || s.id !== CORRELATION_LINE_ID)
    .map((s) => ({
      ...s,
      // A name the user gave stays as it is
      name:
        s.name === CORRELATION_LEGEND
          ? t('analysis.correlation.lineName', describeFit())
          : fillFit(s.name),
    }))

  return {
    ...chartConfig.value,
    series: [
      ...series.filter((s) => s.id !== CORRELATION_LINE_ID),
      ...series.filter((s) => s.id === CORRELATION_LINE_ID),
    ],
  }
})

function downloadChart() {
  showDownloadDialog.value = true
}
</script>
