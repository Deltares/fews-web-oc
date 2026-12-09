<template>
  <v-list-item>
    <div class="d-flex align-center ga-2">
      <UiIcon
        name="mdi-circle"
        size="1em"
        :style="{ color, opacity: item?.isCurrent ? 0.38 : undefined }"
      />

      <div>
        <v-list-item-title class="selected-task-run-title">
          {{ workflowName }}
        </v-list-item-title>

        <v-list-item-subtitle class="selected-task-run-subtitle">
          {{ timeZeroString }}
        </v-list-item-subtitle>
      </div>
      <slot name="append" />
    </div>
  </v-list-item>
</template>

<script setup lang="ts">
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import type { TaskRun } from '@/lib/taskruns'
import { useAvailableWorkflowsStore } from '@/stores/availableWorkflows'
import { toHumanReadableDateTime } from '@/lib/date'
import { useTaskRunColorsStore } from '@/stores/taskRunColors'
import { computed } from 'vue'

interface Props {
  item: TaskRun | undefined
}
const { item } = defineProps<Props>()

const availableWorkflowsStore = useAvailableWorkflowsStore()
const taskRunColorsStore = useTaskRunColorsStore()

const workflowName = computed(() => {
  if (!item) return 'Unknown task'
  const workflow = availableWorkflowsStore.byId(item.workflowId)
  return workflow ? workflow.name : 'Unknown workflow'
})

const timeZeroString = computed(() => {
  if (!item) return ''
  return toHumanReadableDateTime(item.timeZeroTimestamp)
})

const color = computed(() => {
  if (!item) return
  return taskRunColorsStore.getColor(item.taskRunId)
})
</script>

<style scoped>
.selected-task-run-title {
  line-height: 1;
  font-size: 0.875rem;
}

.selected-task-run-subtitle {
  font-size: 0.75rem;
}
</style>
