<template>
  <UiCard variant="outlined" @click="toggleTaskSelection">
    <Collapsible v-model:open="expanded">
      <div class="tw:flex tw:items-center tw:gap-2 tw:ps-1">
        <UiCheckbox
          :model-value="selected"
          :style="{ '--ui-brand': taskRunColor }"
          :disabled="task.isCurrent && !isPicked"
          :aria-label="t('workflow.visualizeInCharts')"
          :title="t('workflow.visualizeInCharts')"
          @click.stop
          @update:model-value="toggleTaskSelection"
        />
        <span
          class="tw:flex-none tw:text-xs tw:text-muted tw:tabular-nums"
          :title="`T0: ${timeZeroString}`"
        >
          {{ shortTimeZeroString }}
        </span>
        <div class="tw:min-w-0 tw:flex-1 tw:py-1 tw:text-sm">
          <div
            :class="{ 'tw:truncate': !expanded }"
            :title="expanded ? undefined : workflowTitle"
          >
            {{ workflowTitle }}
          </div>
          <div
            v-if="whatIfTemplate"
            class="tw:text-xs tw:text-muted"
            :class="{ 'tw:truncate': !expanded }"
            :title="expanded ? undefined : whatIfTemplate.name"
          >
            {{ whatIfTemplate.name }}
          </div>
          <SingleLineWithOverflowTooltip
            v-if="task.description"
            class="tw:text-xs tw:text-muted"
            :text="task.description"
          />
        </div>
        <UiTooltip v-if="isCurrentUsersTask" :text="t('workflow.startedByMe')">
          <template #activator="{ props }">
            <UiIcon name="mdi-account" size="sm" v-bind="props" />
          </template>
        </UiTooltip>
        <CollapsibleTrigger>
          <template #render="{ props: triggerProps }">
            <UiIconButton
              v-bind="triggerProps"
              class="tw:flex-none"
              :label="workflowTitle"
              :icon="expanded ? 'mdi-chevron-up' : 'mdi-chevron-down'"
              @click.stop
            />
          </template>
        </CollapsibleTrigger>
      </div>
      <CollapsiblePanel>
        <div class="tw:p-2">
          <DataTable :tableData="tableData" />
          <template v-if="task.whatIfScenario">
            <UiDivider class="tw:my-2" />
            <WhatIfScenarioSummary
              :what-if-scenario="task.whatIfScenario"
              :num-columns="2"
            />
          </template>
        </div>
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
import type { TaskRun } from '@/lib/taskruns'
import {
  Collapsible,
  CollapsiblePanel,
  CollapsibleTrigger,
} from '@ui-sdk/vue/collapsible'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import ForecastRange from './ForecastRange.vue'
import DataTable from '@/components/general/DataTable.vue'
import { useTaskRunDetails } from '@/services/useTaskRunDetails'
import { useTaskRunsStore } from '@/stores/taskRuns'
import { useTaskRunColorsStore } from '@/stores/taskRunColors'
import WhatIfScenarioSummary from '@/components/tasks/WhatIfScenarioSummary.vue'
import SingleLineWithOverflowTooltip from '../general/SingleLineWithOverflowTooltip.vue'

const { t } = useI18n()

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

const isPicked = computed(() => taskRunsStore.taskRunIsSelected(task))
// The current run is always shown; a picked one can still be taken away
const selected = computed(() => isPicked.value || !!task.isCurrent)

const {
  workflowTitle,
  whatIfTemplate,
  timeZeroString,
  shortTimeZeroString,
  tableData,
} = useTaskRunDetails(() => task)

function toggleTaskSelection() {
  if (task.isCurrent && !isPicked.value) return
  taskRunsStore.toggleTaskRun(task)

  if (isPicked.value) taskRunColorsStore.assignColor(task.taskRunId)
  else taskRunColorsStore.releaseColor(task.taskRunId)
}
</script>
