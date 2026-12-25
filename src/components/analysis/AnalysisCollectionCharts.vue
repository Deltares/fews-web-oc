<template>
  <div class="tw:overflow-y-auto">
    <template v-for="chart in collection.charts" :key="chart.id">
      <AnalysisFilterChart
        v-if="chart.type === 'filter'"
        v-model:domain="visibleDomain"
        :chart
        :subplot="chart.subplot"
        :series
        :brushSeries
        :loadStatus
        :fullBrushDomain
        :group="chartGroup"
        :settings
        :startTime
        :endTime
        @remove="removeChart(chart)"
        @update:chart="updateChart"
      />
      <AnalysisCorrelationChart
        v-else-if="chart.type === 'correlation'"
        :chart
        :settings
        :startTime
        :endTime
        @remove="removeChart(chart)"
        @update:chart="updateChart"
      />
      <AnalysisAsyncChart
        v-else-if="chart.type === 'async'"
        :chart
        @addChart="emit('addChart', $event)"
        @remove="removeChart(chart)"
        @update:chart="updateChart"
      />
      <AnalysisProductChart
        v-else-if="chart.type === 'product'"
        :chart
        @remove="removeChart(chart)"
        @update:chart="updateChart"
      />
      <AnalysisUnsupportedChart
        v-else
        :chart="chart"
        @remove="removeChart(chart)"
        @update:chart="updateChart"
      />
    </template>
  </div>
</template>

<script setup lang="ts">
import AnalysisProductChart from './AnalysisProductChart.vue'
import AnalysisFilterChart from './AnalysisFilterChart.vue'
import AnalysisCorrelationChart from './AnalysisCorrelationChart.vue'
import AnalysisAsyncChart from './AnalysisAsyncChart.vue'
import AnalysisUnsupportedChart from './AnalysisUnsupportedChart.vue'
import type { Chart, Collection, CollectionEmits } from '@/lib/analysis'
import type { Series } from '@/lib/timeseries/timeSeries'
import type { SeriesLoadStatus } from '@/lib/timeseries/loadStatus'
import type { ComponentSettings } from '@/lib/topology/componentSettings'
import { useChartHandlers } from '@/services/useChartHandlers'

interface Props {
  series: Record<string, Series>
  brushSeries: Record<string, Series>
  fullBrushDomain: [Date, Date]
  loadStatus?: SeriesLoadStatus
  settings: ComponentSettings
  startTime: Date
  endTime: Date
}

defineProps<Props>()
const visibleDomain = defineModel<[Date, Date]>('domain')

const collection = defineModel<Collection>('collection', {
  required: true,
})

const emit = defineEmits<CollectionEmits>()

const chartGroup = useChartHandlers()

function removeChart(chart: Chart) {
  collection.value = {
    ...collection.value,
    charts: collection.value.charts.filter(({ id }) => id !== chart.id),
  }
}

function updateChart(updatedChart: Chart) {
  collection.value = {
    ...collection.value,
    charts: collection.value.charts.map((chart) =>
      chart.id === updatedChart.id ? updatedChart : chart,
    ),
  }
}
</script>
