<template>
  <span class="tw:flex tw:min-w-0 tw:items-center tw:gap-2 tw:text-start">
    <UiIcon
      name="mdi-circle"
      size="1em"
      class="tw:shrink-0"
      :style="{ color, opacity: item?.isCurrent ? 0.38 : undefined }"
    />
    <span class="tw:flex tw:min-w-0 tw:flex-col">
      <span class="selected-task-run-title tw:truncate">
        {{ workflowName }}
      </span>
      <span class="selected-task-run-subtitle tw:truncate tw:text-(--ui-muted)">
        {{ timeZeroString }}
      </span>
      <span v-if="nonCurrent" class="tw:sr-only">{{
        t('runNotice.nonCurrent')
      }}</span>
    </span>
    <slot name="append" />
  </span>
</template>

<script setup lang="ts">
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import type { TaskRun } from '@/lib/taskruns'
import { useAvailableWorkflowsStore } from '@/stores/availableWorkflows'
import { toHumanReadableDateTime } from '@/lib/date'
import { useTaskRunColorsStore } from '@/stores/taskRunColors'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

interface Props {
  item: TaskRun | undefined
  /** Said to a screen reader; the dot alone does not tell */
  nonCurrent?: boolean
}
const { item } = defineProps<Props>()
const { t } = useI18n()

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
  line-height: 1.1;
  font-weight: normal;
  text-transform: none;
}

.selected-task-run-subtitle {
  font-size: 0.75rem;
  line-height: 1.1;
  font-weight: normal;
  text-transform: none;
}
</style>
