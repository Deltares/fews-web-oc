<template>
  <AnalysisAddButton
    :disabled="numberOfNewCharts === 0"
    :title="t('analysis.createCharts')"
    :loading="loadingNewCharts"
    class="tw:mr-2"
    @click="emit('addToChart')"
  />

  <UiMenu>
    <UiMenuTrigger
      variant="filled"
      :disabled="!filterCharts.length || loadingAddToChart"
    >
      <UiProgressCircular v-if="loadingAddToChart" indeterminate />
      <UiIcon v-else name="mdi-playlist-plus" />
      {{ t('analysis.addToChart') }}
    </UiMenuTrigger>
    <UiMenuContent>
      <UiMenuItem
        v-for="chart in filterCharts"
        :key="chart.id"
        :value="chart.id"
        @select="emit('addToChart', chart)"
      >
        <UiIcon name="mdi-chart-bar" />
        {{ chart.title }}
      </UiMenuItem>
    </UiMenuContent>
  </UiMenu>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import UiProgressCircular from '@/components/ui/progress/UiProgressCircular.vue'
import UiMenuTrigger from '@/components/ui/menu/UiMenuTrigger.vue'
import UiMenuItem from '@/components/ui/menu/UiMenuItem.vue'
import UiMenuContent from '@/components/ui/menu/UiMenuContent.vue'
import { UiMenu } from '@/components/ui/menu'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import AnalysisAddButton from './AnalysisAddButton.vue'
import { canAddFilterToChart, Chart } from '@/lib/analysis'
import type { FilterActionsFilter } from '@deltares/fews-pi-requests'
import { computed } from 'vue'

interface Props {
  charts: Chart[]
  filters: FilterActionsFilter[]
  loadingNewCharts?: boolean
  loadingAddToChart?: boolean
}
const props = defineProps<Props>()

interface Emits {
  addToChart: [chart?: Chart]
}
const emit = defineEmits<Emits>()
const { t } = useI18n()

const filterCharts = computed(() => {
  if (props.filters.length === 0) return []

  return props.charts.filter(
    (chart) =>
      chart.type === 'filter' &&
      props.filters.every((filter) => canAddFilterToChart(chart, filter)),
  )
})

const numberOfNewCharts = computed(() => props.filters.length)
</script>
