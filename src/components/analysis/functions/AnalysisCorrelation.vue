<template>
  <div class="tw:flex tw:flex-col tw:h-full tw:p-2 tw:gap-1">
    <GroupSelect
      class="tw:flex-none"
      v-model="selectedTimeseries"
      :items="allSeries"
      :label="t('analysis.correlation.xAxis')"
      :getItemValue="(item) => item.series"
      :getItemTitle="(item) => item.series.legend ?? ''"
      :getItemColor="(item) => item.series.color ?? 'black'"
      :getItemGroupTitle="(item) => item.chart.title"
      :groupBy="(item) => item.chart.id"
    />

    <GroupSelect
      class="tw:flex-none"
      v-model="selectedSecondTimeseries"
      :items="allSeries"
      :label="t('analysis.correlation.yAxis')"
      :getItemValue="(item) => item.series"
      :getItemTitle="(item) => item.series.legend ?? ''"
      :getItemColor="(item) => item.series.color ?? 'black'"
      :getItemGroupTitle="(item) => item.chart.title"
      :groupBy="(item) => item.chart.id"
    />

    <div class="tw:flex tw:flex-none tw:gap-2">
      <SelectCard
        class="tw:flex-1 tw:w-full"
        v-model="selectedRegressionEquation"
        :items="regressionEquations"
        :label="t('analysis.correlation.regressionEquation')"
        :getItemValue="(item) => item"
        :getItemTitle="getRegressionTitle"
      />
      <div class="tw:flex-1 tw:w-full">
        <div class="tw:h-8">
          <span> {{ t('thresholds.thresholds') }}</span>
        </div>

        <UiNumberField
          v-model="upperThreshold"
          :label="t('analysis.correlation.upperThreshold')"
          class="tw:mb-2"
        />

        <UiNumberField
          v-model="lowerThreshold"
          :label="t('analysis.correlation.lowerThreshold')"
        />
      </div>
    </div>

    <UiSpacer />
    <div class="tw:flex tw:pt-2">
      <UiSpacer />
      <AnalysisAddButton
        :disabled="!selectedTimeseries || !selectedSecondTimeseries"
        @click="addChart"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import UiSpacer from '@/components/ui/layout/UiSpacer.vue'
import UiNumberField from '@/components/ui/field/UiNumberField.vue'
import AnalysisAddButton from '@/components/analysis/AnalysisAddButton.vue'
import GroupSelect from '@/components/general/GroupSelect.vue'
import SelectCard from '@/components/general/SelectCard.vue'
import { computed, ref, watch } from 'vue'
import { Chart, CorrelationChart, getValidFilterCharts } from '@/lib/analysis'
import { Series } from '@/lib/timeseries/timeSeries'
import { CorrelationFilter } from '@deltares/fews-pi-requests'
import {
  getCorrelationSubplot,
  RegressionEquation,
  regressionEquations,
} from '@/lib/analysis/correlation'
import { uid } from '@/lib/utils/uid'
import { getFilterSubplotTitle } from '@/lib/analysis/filter'
import type { FilterSubplotItem } from '@/lib/analysis/types'

import { useI18n } from 'vue-i18n'

const { t } = useI18n()

function getRegressionTitle({ value }: RegressionEquation) {
  const key = String(value).replace(' ', '_')
  return t(`analysis.correlation.regressions.${key}`)
}

interface Props {
  charts: Chart[]
  series: Record<string, Series>
  isActive?: boolean
}

const props = defineProps<Props>()

interface Emits {
  addChart: [chart: Chart]
}
const emit = defineEmits<Emits>()

const allSeries = computed(() => getValidFilterCharts(props.charts))

const selectedTimeseries = ref<FilterSubplotItem>()
const selectedSecondTimeseries = ref<FilterSubplotItem>()
const selectedRegressionEquation = ref<RegressionEquation>(
  regressionEquations[0],
)
const upperThreshold = ref<number | null | undefined>(undefined)
const lowerThreshold = ref<number | null | undefined>(undefined)

watch(() => props.isActive, clearSelections)
function clearSelections() {
  selectedTimeseries.value = undefined
  selectedSecondTimeseries.value = undefined
}

function addChart() {
  if (!selectedTimeseries.value) return
  if (!selectedSecondTimeseries.value) return

  const request1 = selectedTimeseries.value?.request ?? ''
  const request2 = selectedSecondTimeseries.value?.request ?? ''
  const name1 = selectedTimeseries.value.legend ?? ''
  const name2 = selectedSecondTimeseries.value.legend ?? ''

  const { value: regressionEquation } = selectedRegressionEquation.value

  const filter: CorrelationFilter = {
    timeSeriesIdXaxis: request1,
    timeSeriesIdYaxis: request2,
    regressionEquation,
  }

  if (upperThreshold.value !== undefined && upperThreshold.value !== null) {
    filter.upperThreshold = upperThreshold.value
  }

  if (lowerThreshold.value !== undefined && lowerThreshold.value !== null) {
    filter.lowerThreshold = lowerThreshold.value
  }

  const chart: CorrelationChart = {
    id: uid(),
    type: 'correlation',
    title: `Correlation between ${getFilterSubplotTitle({
      items: [selectedTimeseries.value, selectedSecondTimeseries.value],
    })}`,
    filter,
    subplot: getCorrelationSubplot(name1, name2),
  }

  emit('addChart', chart)
}
</script>
