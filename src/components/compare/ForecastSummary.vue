<template>
  <UiCard
    variant="outlined"
    :data-task-run-id="task.taskRunId"
    @click="toggleTaskSelection"
  >
    <Collapsible v-model:open="expanded">
      <div class="tw:flex tw:items-center tw:gap-2 tw:ps-1">
        <UiCheckbox
          v-if="!isAlwaysShown"
          :model-value="isPicked"
          :style="{ '--ui-brand': color ?? 'var(--ui-contrast)' }"
          :aria-label="t('workflow.visualizeRunInCharts', { run: runName })"
          :title="t('workflow.visualizeInCharts')"
          :data-list-action="''"
          :tabindex="tabindex"
          @click.stop
          @update:model-value="toggleTaskSelection"
        />
        <!-- In the place of the checkbox: shown, and nothing to change -->
        <UiIcon
          v-else
          name="mdi-check"
          class="tw:flex-none"
          :size="20"
          color="muted"
          :label="t('workflow.alwaysShown')"
          :title="t('workflow.alwaysShown')"
        />
        <!-- Above the T0, which leaves the name its room -->
        <span class="tw:flex tw:flex-none tw:flex-col">
          <RunMark
            v-if="isAlwaysShown || isPicked"
            :task-run-id="task.taskRunId"
            :color="color"
          />
          <span
            class="tw:text-xs tw:text-muted tw:tabular-nums"
            :title="`T0: ${timeZeroString}`"
          >
            {{ shortTimeZeroString }}
          </span>
        </span>
        <!-- The choice of the map wraps below the name where it is narrow -->
        <div
          class="tw:flex tw:min-w-0 tw:flex-1 tw:flex-wrap tw:items-center tw:gap-x-1 tw:py-1 tw:text-sm"
        >
          <div class="tw:min-w-0 tw:grow tw:basis-24">
            <div
              :class="{ 'tw:truncate': !expanded }"
              :title="expanded ? undefined : workflowTitle"
            >
              {{ workflowTitle }}
            </div>
            <div
              v-if="whatIfName"
              class="tw:text-xs tw:text-muted"
              :class="{ 'tw:truncate': !expanded }"
              :title="expanded ? undefined : whatIfName"
            >
              {{ whatIfName }}
            </div>
            <SingleLineWithOverflowTooltip
              v-if="task.description"
              class="tw:text-xs tw:text-muted"
              :text="task.description"
            />
            <div v-if="state" class="tw:text-xs tw:text-muted">{{ state }}</div>
          </div>
          <UiButton
            v-if="onMap !== undefined"
            class="tw:ms-auto tw:flex-none tw:px-1!"
            :class="{ 'tw:text-muted!': !onMap }"
            size="sm"
            :prepend-icon="onMap ? 'mdi-radiobox-marked' : 'mdi-radiobox-blank'"
            :aria-pressed="onMap"
            :aria-label="t('workflow.onMapRun', { run: runName })"
            :data-list-action="isAlwaysShown ? '' : undefined"
            :tabindex="tabindex"
            @click.stop="emit('chooseMap')"
          >
            {{ t('workflow.onMap') }}
          </UiButton>
        </div>
        <UiTooltip v-if="isCurrentUsersTask" :text="t('workflow.startedByMe')">
          <template #activator="{ props }">
            <UiIcon
              name="mdi-account"
              size="sm"
              :label="t('workflow.startedByMe')"
              v-bind="props"
            />
          </template>
        </UiTooltip>
        <CollapsibleTrigger>
          <template #render="{ props: triggerProps }">
            <UiIconButton
              v-bind="triggerProps"
              class="tw:flex-none"
              :label="t('workflow.runDetails', { run: runName })"
              :icon="expanded ? 'mdi-chevron-up' : 'mdi-chevron-down'"
              :data-list-action="
                isAlwaysShown && onMap === undefined ? '' : undefined
              "
              :tabindex="tabindex"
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
import UiButton from '@/components/ui/button/UiButton.vue'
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
import RunMark from '@/components/timeseries/RunMark.vue'
import { useRunName } from '@/services/useRunName'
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
  /** A picked run that the list of the period does not hold */
  outsidePeriod?: boolean
  /** Whether the map shows this run; undefined without a choice for it */
  onMap?: boolean
  /** Whether the controls of the row are in the tab order */
  tabbable?: boolean
}

const {
  task,
  startTime,
  endTime,
  isCurrentUsersTask = false,
  outsidePeriod = false,
  onMap = undefined,
  tabbable = true,
} = defineProps<Props>()

const emit = defineEmits<{
  /** The run was picked, or a pick was taken away */
  toggled: []
  chooseMap: []
}>()

const tabindex = computed(() => (tabbable ? undefined : -1))

const color = computed(() => taskRunColorsStore.getColor(task.taskRunId))

const expanded = defineModel<boolean>('expanded', {
  required: false,
  default: false,
})

const isPicked = computed(() => taskRunsStore.taskRunIsSelected(task))
/** The current run is always shown; a picked one can still be taken away */
const isAlwaysShown = computed(() => task.isCurrent && !isPicked.value)

const { workflowTitle, timeZeroString, shortTimeZeroString, tableData } =
  useTaskRunDetails(() => task)

const { getRunName, getWhatIfName } = useRunName()
const runName = computed(() => getRunName(task))
const whatIfName = computed(() => getWhatIfName(task))

/** In words what the place in the list alone does not tell */
const state = computed(() =>
  [
    isPicked.value && task.isCurrent ? t('workflow.current') : '',
    outsidePeriod ? t('workflow.outsidePeriod') : '',
  ]
    .filter(Boolean)
    .join(' · '),
)

function toggleTaskSelection() {
  if (isAlwaysShown.value) return
  taskRunsStore.toggleTaskRun(task)

  if (isPicked.value) taskRunColorsStore.assignColor(task.taskRunId)
  else taskRunColorsStore.releaseColor(task.taskRunId)
  emit('toggled')
}
</script>
