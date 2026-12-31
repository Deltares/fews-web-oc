<template>
  <WhatIfDisplay
    :workflows
    :configuration-title="t('analysis.configuration')"
    hide-scenario-select
    hide-description
    hide-runs
    @postTask="addChart"
  />
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import WhatIfDisplay from '@/components/tasksdisplay/WhatIfDisplay.vue'
import { AsyncChart, Chart } from '@/lib/analysis'
import { uid } from '@/lib/utils/uid'
import { useAvailableWorkflowsStore } from '@/stores/availableWorkflows'
import type { ToolboxWorkflow } from '@deltares/fews-pi-requests'
import { computed } from 'vue'

interface Props {
  customToolBox: ToolboxWorkflow
}
const props = defineProps<Props>()
const { t } = useI18n()

interface Emits {
  addChart: [chart: Chart]
}
const emit = defineEmits<Emits>()

const workflowsStore = useAvailableWorkflowsStore()

const workflows = computed(() => {
  const workflow = workflowsStore.byId(props.customToolBox.workflowId)
  return workflow ? [workflow] : []
})

function addChart(taskId: string | undefined) {
  if (taskId === undefined) return

  const results = props.customToolBox.results
  const title = props.customToolBox.name

  const chart: AsyncChart = {
    id: uid(),
    type: 'async',
    title,
    taskId,
    results,
  }

  emit('addChart', chart)
}
</script>
