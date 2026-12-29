<template>
  <UiCard
    variant="outlined"
    :data-task-run-id="task.taskRunId"
    @click="toggleTaskSelection"
  >
    <Collapsible v-model:open="expanded">
      <div ref="row" class="tw:flex tw:items-center tw:gap-2 tw:ps-1">
        <UiCheckbox
          v-if="!isAlwaysShown"
          :model-value="isPicked"
          :style="checkboxColors"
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
        <!-- The mark and the choice of the map above the T0, so that the name
             keeps its room and the row its height -->
        <span class="tw:flex tw:flex-none tw:flex-col">
          <span
            v-if="isAlwaysShown || isPicked || onMap !== undefined"
            class="tw:flex tw:items-center tw:justify-between tw:gap-1"
          >
            <RunMark
              v-if="isAlwaysShown || isPicked"
              :task-run-id="task.taskRunId"
              :color="color"
            />
            <UiIconButton
              v-if="onMap !== undefined"
              class="forecast-summary__map tw:ms-auto"
              :class="{ 'tw:text-muted!': !onMap }"
              size="sm"
              :variant="onMap ? 'filled' : 'text'"
              :icon="onMap ? 'mdi-map' : 'mdi-map-outline'"
              :label="t('workflow.showOnMapRun', { run: runName })"
              :aria-pressed="onMap"
              data-list-action
              :tabindex="tabindex"
              @click.stop="emit('chooseMap')"
            />
          </span>
          <span
            class="tw:text-xs tw:text-muted tw:tabular-nums"
            :title="`T0: ${timeZeroString}`"
          >
            {{ shortTimeZeroString }}
          </span>
        </span>
        <div class="tw:min-w-0 tw:flex-1 tw:py-1 tw:text-sm">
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
      :startForecastTime="toDate(task.outputStartTimestamp)"
      :endForecastTime="toDate(task.outputEndTimestamp)"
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
import { computed, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { color as parseColor } from 'd3'
import ForecastRange from './ForecastRange.vue'
import DataTable from '@/components/general/DataTable.vue'
import RunMark from '@/components/timeseries/RunMark.vue'
import { onColor } from '@/services/useBranding/palette'
import { useRunColor } from '@/services/useRunColor'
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
  /** The name of its controls, which tells it from the other runs */
  name?: string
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
  name = undefined,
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
const row = useTemplateRef<HTMLElement>('row')
const ownColor = useRunColor(color, row)
/** The box in the color of the line, with a tick that is visible on it */
const checkboxColors = computed(() => {
  const { value } = ownColor
  if (!value) {
    return {
      '--ui-brand': 'var(--ui-contrast)',
      '--ui-brand-contrast': 'var(--ui-surface)',
    }
  }
  const hex = parseColor(value)?.formatHex()
  return {
    '--ui-brand': value,
    ...(hex ? { '--ui-brand-contrast': onColor(hex) } : {}),
  }
})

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
const runName = computed(() => name ?? getRunName(task))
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

function toDate(timestamp: number | null): Date | undefined {
  return timestamp === null ? undefined : new Date(timestamp)
}

function toggleTaskSelection() {
  if (isAlwaysShown.value) return
  taskRunsStore.toggleTaskRun(task)

  if (isPicked.value) taskRunColorsStore.assignColor(task.taskRunId)
  else taskRunColorsStore.releaseColor(task.taskRunId)
  emit('toggled')
}
</script>

<style scoped>
/* A little smaller than other small buttons, and down into the space above the
   T0: the row keeps its height and the card does not cut it off */
.forecast-summary__map {
  width: calc(var(--ui-control-height-sm) - 0.375rem);
  height: calc(var(--ui-control-height-sm) - 0.375rem);
  align-self: flex-start;
  margin-block-end: -0.125rem;
}

/* The target stays as large as that of a small button */
.forecast-summary__map::before {
  min-width: max(1.5rem, var(--ui-target-size));
  min-height: max(1.5rem, var(--ui-target-size));
}
</style>
