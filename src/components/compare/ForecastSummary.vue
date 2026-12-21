<template>
  <UiCard variant="outlined" @click="toggleTaskSelection">
    <Collapsible v-model:open="expanded" class="tw:py-2 tw:px-1">
      <div class="tw:flex tw:items-center tw:gap-1">
        <div>
          <UiCheckbox
            :model-value="selected"
            :style="{ '--ui-brand': taskRunColor }"
            :disabled="task.isCurrent"
            aria-label="Visualize in charts"
            title="Visualize in charts"
            @click.stop
            @update:model-value="toggleTaskSelection"
          />
        </div>
        <div
          class="tw:min-w-0 tw:flex-1"
          :class="expanded ? 'tw:whitespace-normal' : 'tw:truncate'"
        >
          {{ workflowTitle }}
          <div class="tw:text-sm tw:text-(--ui-muted)">
            <div v-if="whatIfTemplate" :class="{ 'tw:truncate': !expanded }">
              {{ whatIfTemplate.name }}
            </div>
            <SingleLineWithOverflowTooltip
              v-if="task.description"
              :text="task.description"
            />
            <div :class="{ 'tw:truncate': !expanded }">
              {{ timeZeroString }}
            </div>
          </div>
        </div>
        <UiTooltip v-if="isCurrentUsersTask" :text="t('workflow.startedByMe')">
          <template #activator="{ props }">
            <UiIcon name="mdi-account" size="1.25em" v-bind="props" />
          </template>
        </UiTooltip>
        <CollapsibleTrigger>
          <template #render="{ props: triggerProps }">
            <UiIconButton
              v-bind="triggerProps"
              size="sm"
              :label="workflowTitle"
              :icon="expanded ? 'mdi-chevron-up' : 'mdi-chevron-down'"
              @click.stop
            />
          </template>
        </CollapsibleTrigger>
      </div>
      <CollapsiblePanel>
        <DataTable class="tw:mt-4" :tableData="tableData" />
        <template v-if="task.whatIfScenario">
          <UiDivider class="tw:my-2" />
          <WhatIfScenarioSummary
            :what-if-scenario="task.whatIfScenario"
            :num-columns="2"
          />
        </template>
      </CollapsiblePanel>
    </Collapsible>
    <ForecastRange
      v-if="startTime && endTime"
      :startTime="startTime"
      :endTime="endTime"
      :timeZero="new Date(task.timeZeroTimestamp ?? 0)"
      :startForecastTime="new Date(task.outputStartTimestamp ?? 0)"
      :endForecastTime="new Date(task.outputEndTimestamp ?? 0)"
    />
  </UiCard>
</template>
<script setup lang="ts">
import UiDivider from '@/components/ui/divider/UiDivider.vue'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import UiTooltip from '@/components/ui/tooltip/UiTooltip.vue'
import UiCheckbox from '@/components/ui/field/UiCheckbox.vue'
import UiCard from '@/components/ui/card/UiCard.vue'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import { TaskRun, TaskStatus } from '@/lib/taskruns'
import { useAvailableWorkflowsStore } from '@/stores/availableWorkflows'
import {
  Collapsible,
  CollapsiblePanel,
  CollapsibleTrigger,
} from '@ui-sdk/vue/collapsible'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import ForecastRange from './ForecastRange.vue'
import DataTable from '@/components/general/DataTable.vue'
import {
  toDateAbsDifferenceString,
  toDateRangeString,
  toHumanReadableDateTime,
} from '@/lib/date'
import { useAvailableWhatIfTemplatesStore } from '@/stores/availableWhatIfTemplates'
import { useTaskRunsStore } from '@/stores/taskRuns'
import { useTaskRunColorsStore } from '@/stores/taskRunColors'
import WhatIfScenarioSummary from '@/components/tasks/WhatIfScenarioSummary.vue'
import SingleLineWithOverflowTooltip from '../general/SingleLineWithOverflowTooltip.vue'

const { t } = useI18n()

const availableWorkflowsStore = useAvailableWorkflowsStore()
const availableWhatIfTemplatesStore = useAvailableWhatIfTemplatesStore()
const taskRunsStore = useTaskRunsStore()
const taskRunColorsStore = useTaskRunColorsStore()

interface Props {
  task: TaskRun
  startTime: Date | null
  endTime: Date | null
  isCurrentUsersTask?: boolean
}

const {
  task,
  startTime,
  endTime,
  isCurrentUsersTask = false,
} = defineProps<Props>()

const taskRunColor = computed(() => {
  // Get color from store, fallback to contrast color if not found
  return taskRunColorsStore.getColor(task.taskRunId) || 'var(--ui-contrast)'
})

const expanded = defineModel<boolean>('expanded', {
  required: false,
  default: false,
})

const selected = computed(
  () => taskRunsStore.taskRunIsSelected(task) || !!task.isCurrent,
)

const tableData = computed(() => [
  {
    columns: [{ header: 'Task Description', value: task.description }],
  },
  {
    columns: [
      { header: 'Workflow Description', value: workflow.value?.description },
    ],
  },
  {
    columns: [
      { header: 'User', value: task.userId ?? 'No user' },
      { header: 'Task run ID', value: task.taskRunId },
    ],
  },
  {
    columns: [{ header: 'T0', value: timeZeroString.value }],
  },
  {
    columns: [
      {
        header: 'Output time span',
        subHeader: outputTimeDifferenceString.value,
        value: outputTimeString.value,
      },
    ],
  },
  {
    columns: [
      {
        header: 'Task duration',
        subHeader: taskDurationDifferenceString.value,
        value: taskDurationString.value,
      },
    ],
  },
  {
    columns: [
      {
        header: 'Expected completion time',
        value: expectedCompletionTimeString.value,
      },
    ],
  },
])

const workflow = computed(() => availableWorkflowsStore.byId(task.workflowId))

const whatIfTemplate = computed(() =>
  availableWhatIfTemplatesStore.byId(workflow.value?.whatIfTemplateId),
)

const expectedRunTimeSeconds = computed(
  () => workflow.value?.expectedRuntimeSeconds ?? null,
)

const workflowTitle = computed(() => workflow.value?.name ?? 'Unknown workflow')

const isRunning = computed<boolean>(() => task.status === TaskStatus.Running)

const timeZeroString = computed<string>(() =>
  toHumanReadableDateTime(task.timeZeroTimestamp),
)

const taskDurationString = computed(() =>
  toDateRangeString(task.dispatchTimestamp, task.completionTimestamp),
)

const taskDurationDifferenceString = computed(() =>
  toDateAbsDifferenceString(task.dispatchTimestamp, task.completionTimestamp),
)

const outputTimeString = computed(() =>
  toDateRangeString(task.outputStartTimestamp, task.outputEndTimestamp),
)

const outputTimeDifferenceString = computed(() =>
  toDateAbsDifferenceString(task.outputStartTimestamp, task.outputEndTimestamp),
)

const expectedCompletionTimeString = computed(() => {
  if (!isRunning.value) return

  const expectedRunTime = expectedRunTimeSeconds.value
  if (expectedRunTime === null || task.dispatchTimestamp === null) {
    return
  }
  const expectedCompletionTimestamp =
    task.dispatchTimestamp + expectedRunTime * 1000
  return toHumanReadableDateTime(expectedCompletionTimestamp)
})

function toggleTaskSelection() {
  if (task.isCurrent) return
  taskRunsStore.toggleTaskRun(task)

  // Assign a color to the task if it doesn't have one already
  if (!taskRunColorsStore.getColor(task.taskRunId)) {
    taskRunColorsStore.assignColor(task.taskRunId)
  }
}
</script>
