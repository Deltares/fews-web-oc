<template>
  <AnalysisChartCard :chart="chart" v-bind="$attrs">
    <UiCardText>
      <UiAlert class="tw:mx-5">
        {{ t('analysis.unsupportedChart', { type: chart.type }) }}
      </UiAlert>
    </UiCardText>
  </AnalysisChartCard>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import UiCardText from '@/components/ui/card/UiCardText.vue'
import UiAlert from '@/components/ui/alert/UiAlert.vue'
import AnalysisChartCard from '@/components/analysis/AnalysisChartCard.vue'
import { Chart } from '@/lib/analysis'

interface Props {
  chart: Chart
}
defineProps<Props>()
const { t } = useI18n()
</script>
