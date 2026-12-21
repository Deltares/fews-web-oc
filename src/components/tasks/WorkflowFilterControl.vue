<template>
  <UiFilterSelect
    v-model="selectedWorkflowIds"
    :items="workflowItems"
    :label="t('workflow.workflows')"
    sortItems
    searchable
  />
</template>
<script setup lang="ts">
import { useAvailableWorkflowsStore } from '@/stores/availableWorkflows'

import UiFilterSelect from '@/components/ui/select/UiFilterSelect.vue'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()

const availableWorkflowsStore = useAvailableWorkflowsStore()
const selectedWorkflowIds = defineModel<string[]>({ required: true })

const workflowItems = computed(() =>
  availableWorkflowsStore.workflows.map((workflow) => {
    const id = workflow.id
    const isPreferred =
      availableWorkflowsStore.preferredWorkflowIds.includes(id)
    return {
      id,
      title: workflow.name,
      value: workflow.id,
      isPreferred,
    }
  }),
)
</script>
