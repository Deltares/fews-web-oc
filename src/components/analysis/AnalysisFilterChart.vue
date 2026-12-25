<template>
  <AnalysisPlotChart
    v-model:domain="visibleDomain"
    :chart
    :config
    :series
    :loadStatus
    :settings
    :group="chartGroup"
    :startTime
    :endTime
    v-bind="$attrs"
    @download="downloadChart"
  >
    <template #brush="{ margin }">
      <TimeSeriesChartBrush
        v-if="showBrush"
        :domain="visibleDomain ?? xDomain"
        @update:domain="visibleDomain = $event"
        :fullDomain="fullBrushDomain"
        :config
        :series="brushSeries"
        :settings="settings.charts.timeSeriesChart"
        :mainChartMargin="margin"
        :group
      />
    </template>
  </AnalysisPlotChart>
  <TimeSeriesFileDownloadComponent
    v-model="showDownloadDialog"
    :filter
    :startTime="visibleDomain?.[0] ?? startTime"
    :endTime="visibleDomain?.[1] ?? endTime"
  />
</template>

<script setup lang="ts">
import AnalysisPlotChart from '@/components/analysis/AnalysisPlotChart.vue'
import TimeSeriesChartBrush from '@/components/charts/TimeSeriesChartBrushSwitch.vue'
import TimeSeriesFileDownloadComponent from '@/components/download/TimeSeriesFileDownloadComponent.vue'
import { timeSeriesDisplayToChartConfig } from '@/lib/charts/timeSeriesDisplayToChartConfig'
import type { FilterChart } from '@/lib/analysis'
import type { Series } from '@/lib/timeseries/timeSeries'
import type { SeriesLoadStatus } from '@/lib/timeseries/loadStatus'
import type { ComponentSettings } from '@/lib/topology/componentSettings'
import { computed, ref } from 'vue'
import { getSubplotWithDomain } from '@/lib/display'
import { useUserSettingsStore } from '@/stores/userSettings'
import type { ChartGroup } from '@/lib/charts/types/TimeSeriesChartProps'
import { createChartHandlersGroup } from '@/services/useChartHandlers'

interface Props {
  chart: FilterChart
  series: Record<string, Series>
  brushSeries: Record<string, Series>
  fullBrushDomain: [Date, Date]
  loadStatus?: SeriesLoadStatus
  group?: ChartGroup
  settings: ComponentSettings
  startTime?: Date
  endTime?: Date
}

const props = defineProps<Props>()

const userSettings = useUserSettingsStore()
const showDownloadDialog = ref(false)
const localChartGroup = createChartHandlersGroup()

const showBrush = computed(
  () => userSettings.get('charts.brush')?.value === true,
)

const xDomain = computed(
  () =>
    props.chart.domain ??
    (props.startTime && props.endTime
      ? ([props.startTime, props.endTime] as [Date, Date])
      : undefined),
)

const visibleDomain = defineModel<[Date, Date]>('domain')

const chartGroup = computed(() =>
  props.chart.domain ? localChartGroup : props.group,
)

const config = computed(() =>
  getSubplotWithDomain(
    timeSeriesDisplayToChartConfig(props.chart.subplot),
    xDomain.value,
  ),
)

const filter = computed(() => ({
  timeSeriesIds: props.chart.requests
    .flatMap((r) => r.key ?? [])
    .filter((v, i, a) => a.indexOf(v) === i),
  useDisplayUnits: userSettings.useDisplayUnits,
  convertDatum: userSettings.convertDatum,
  startTime: props.startTime,
  endTime: props.endTime,
}))

function downloadChart() {
  showDownloadDialog.value = true
}
</script>
