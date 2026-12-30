<template>
  <div class="tw:flex tw:flex-col tw:h-full">
    <UiTabs
      v-model="selectedFunction"
      class="tw:h-full"
      align="center"
      :label="t('analysis.functions')"
      :items="tabs"
    >
      <UiTabPanel
        v-for="tab in tabs"
        :key="tab.value"
        :value="tab.value"
        class="tw:min-h-0 tw:flex-1 tw:overflow-auto"
      >
        <AnalysisCorrelation
          v-if="selectedFunction === 'correlation'"
          :charts
          :series
          @addChart="emit('addChart', $event)"
          :isActive="isActive"
        />
        <AnalysisTimeResampling
          v-if="selectedFunction === 'time-resampling'"
          :charts
          :series
          :startTime
          :endTime
          :settings
          @addChart="emit('addChart', $event)"
          :isActive="isActive"
        />
      </UiTabPanel>
    </UiTabs>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import UiTabs from '@/components/ui/tabs/UiTabs.vue'
import UiTabPanel from '@/components/ui/tabs/UiTabPanel.vue'
import AnalysisCorrelation from '@/components/analysis/functions/AnalysisCorrelation.vue'
import AnalysisTimeResampling from '@/components/analysis/functions/AnalysisTimeResampling.vue'
import { computed, ref, watch } from 'vue'
import type { Series } from '@/lib/timeseries/timeSeries'
import type { ComponentSettings } from '@/lib/topology/componentSettings'
import type { Chart, CollectionEmits } from '@/lib/analysis'
import type { DataAnalysisDisplayElement } from '@deltares/fews-pi-requests'

interface Props {
  charts: Chart[]
  series: Record<string, Series>
  startTime?: Date
  endTime?: Date
  config: DataAnalysisDisplayElement
  settings: ComponentSettings
  isActive?: boolean
}

const props = defineProps<Props>()
const { t } = useI18n()

const emit = defineEmits<CollectionEmits>()

const tabs = computed(() => {
  const toolboxes = props.config.toolBoxes
  return [
    {
      enabled: toolboxes?.correlation?.enabled ?? false,
      value: 'correlation',
      icon: 'mdi-function-variant',
      label: t('analysis.correlation.title'),
    },
    {
      enabled: toolboxes?.resampling?.enabled ?? false,
      value: 'time-resampling',
      icon: 'mdi-sigma',
      label: t('analysis.resampling.title'),
    },
  ].filter((tab) => tab.enabled)
})

const selectedFunction = ref(tabs.value[0]?.value)

// Not on the tabs themselves: their labels change with the language
watch(() => tabs.value.map((tab) => tab.value).join(), resetSelectedFunction)
watch(() => props.isActive, resetSelectedFunction)
function resetSelectedFunction() {
  selectedFunction.value = tabs.value[0]?.value
}
</script>
