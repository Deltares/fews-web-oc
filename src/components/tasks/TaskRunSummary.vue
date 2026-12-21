<template>
  <UiCard
    tag="article"
    variant="outlined"
    class="tw:cursor-pointer"
    @click="onExpansionPanelToggle"
  >
    <Collapsible v-model:open="expanded" class="tw:p-2">
      <div class="tw:flex tw:items-center tw:gap-1 tw:text-sm">
        <span class="tw:me-auto">{{ timeZeroString }}</span>
        <span v-if="isCurrentUsersTask" :title="t('workflow.startedByMe')">
          <UiIcon
            name="mdi-account"
            size="1.5em"
            :label="t('workflow.startedByMe')"
          />
        </span>
        <UiIconButton
          v-if="canBeFollowed"
          :icon="isFollowed ? 'mdi-bell' : 'mdi-bell-off'"
          :label="
            t(isFollowed ? 'workflow.following' : 'workflow.notFollowing')
          "
          tooltip
          :aria-pressed="isFollowed"
          @click.stop="toggleFollow"
        />
        <CollapsibleTrigger>
          <template #render="{ props: triggerProps }">
            <UiIconButton
              v-bind="triggerProps"
              :icon="expanded ? 'mdi-chevron-up' : 'mdi-chevron-down'"
              :label="workflowTitle"
              @click.stop
            />
          </template>
        </CollapsibleTrigger>
      </div>
      <div class="tw:flex tw:items-center tw:gap-2">
        <UiTooltip :text="statusString">
          <template #activator="{ props: trigger }">
            <span v-bind="trigger" :class="statusClass">
              <UiIcon :name="statusIcon" size="20px" />
            </span>
          </template>
        </UiTooltip>
        <div
          class="tw:min-w-0 tw:grow"
          :class="expanded ? 'tw:wrap-anywhere' : 'tw:truncate'"
        >
          {{ workflowTitle }}
          <div
            v-if="whatIfTemplate"
            class="tw:text-sm"
            :class="{ 'tw:truncate': !expanded }"
          >
            {{ whatIfTemplate.name }}
          </div>
          <div
            v-if="task.description"
            class="tw:truncate tw:text-sm"
            :title="task.description"
          >
            {{ task.description }}
          </div>
        </div>
      </div>
      <CollapsiblePanel>
        <DataTable class="tw:mt-4" :tableData="tableData" />
        <template v-if="task.whatIfScenario">
          <hr class="tw:my-2 tw:border-border" />
          <WhatIfScenarioSummary
            :what-if-scenario="task.whatIfScenario"
            :num-columns="2"
          />
        </template>
      </CollapsiblePanel>
    </Collapsible>
    <TaskRunProgress
      v-if="isRunning"
      :dispatch-timestamp="task.dispatchTimestamp"
      :expected-runtime-seconds="expectedRunTimeSeconds"
      color="info"
    />
  </UiCard>
</template>

<script setup lang="ts">
import UiCard from '@/components/ui/card/UiCard.vue'
import UiTooltip from '@/components/ui/tooltip/UiTooltip.vue'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import {
  convertTaskStatusToString,
  getColorForTaskStatus,
  getIconForTaskStatus,
  getTaskStatusCategory,
  TaskRun,
  TaskStatus,
  TaskStatusCategory,
} from '@/lib/taskruns'
import { useAvailableWorkflowsStore } from '@/stores/availableWorkflows'
import {
  Collapsible,
  CollapsiblePanel,
  CollapsibleTrigger,
} from '@ui-sdk/vue/collapsible'
import { computed } from 'vue'
import TaskRunProgress from './TaskRunProgress.vue'
import DataTable from '@/components/general/DataTable.vue'
import {
  toDateAbsDifferenceString,
  toDateRangeString,
  toHumanReadableDateTime,
} from '@/lib/date'
import { useAvailableWhatIfTemplatesStore } from '@/stores/availableWhatIfTemplates'
import WhatIfScenarioSummary from './WhatIfScenarioSummary.vue'

import { useI18n } from 'vue-i18n'

const { t } = useI18n()

const availableWorkflowsStore = useAvailableWorkflowsStore()
const availableWhatIfTemplatesStore = useAvailableWhatIfTemplatesStore()

interface Props {
  task: TaskRun
  isCurrentUsersTask?: boolean
  isFollowed?: boolean
}
const props = withDefaults(defineProps<Props>(), {
  isCurrentUsersTask: false,
  isFollowed: false,
})

interface Emits {
  follow: [taskRunId: string]
  unfollow: [taskRunId: string]
}
const emit = defineEmits<Emits>()

const expanded = defineModel<boolean>('expanded', {
  required: false,
  default: false,
})

const tableData = computed(() => [
  {
    columns: [{ header: 'Task Description', value: props.task.description }],
  },
  {
    columns: [
      { header: 'Workflow Description', value: workflow.value?.description },
    ],
  },
  {
    columns: [
      { header: 'User', value: props.task.userId ?? 'No user' },
      { header: 'Task run ID', value: props.task.taskRunId },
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

const workflow = computed(() =>
  availableWorkflowsStore.byId(props.task.workflowId),
)

const whatIfTemplate = computed(() =>
  availableWhatIfTemplatesStore.byId(workflow.value?.whatIfTemplateId),
)

const expectedRunTimeSeconds = computed(
  () => workflow.value?.expectedRuntimeSeconds ?? null,
)

const workflowTitle = computed(() => workflow.value?.name ?? 'Unknown workflow')

const isRunning = computed<boolean>(
  () => props.task.status === TaskStatus.Running,
)

const timeZeroString = computed<string>(() =>
  toHumanReadableDateTime(props.task.timeZeroTimestamp),
)

const taskDurationString = computed(() =>
  toDateRangeString(
    props.task.dispatchTimestamp,
    props.task.completionTimestamp,
  ),
)

const taskDurationDifferenceString = computed(() =>
  toDateAbsDifferenceString(
    props.task.dispatchTimestamp,
    props.task.completionTimestamp,
  ),
)

const outputTimeString = computed(() =>
  toDateRangeString(
    props.task.outputStartTimestamp,
    props.task.outputEndTimestamp,
  ),
)

const outputTimeDifferenceString = computed(() =>
  toDateAbsDifferenceString(
    props.task.outputStartTimestamp,
    props.task.outputEndTimestamp,
  ),
)

const expectedCompletionTimeString = computed(() => {
  if (!isRunning.value) return

  const expectedRunTime = expectedRunTimeSeconds.value
  if (expectedRunTime === null || props.task.dispatchTimestamp === null) {
    return
  }
  const expectedCompletionTimestamp =
    props.task.dispatchTimestamp + expectedRunTime * 1000
  return toHumanReadableDateTime(expectedCompletionTimestamp)
})

const statusString = computed<string>(() =>
  convertTaskStatusToString(props.task.status),
)
const statusColor = computed(() =>
  getColorForTaskStatus(props.task.status, props.task.isCurrent),
)
const statusClass = computed(
  () =>
    ({
      info: 'tw:text-info',
      primary: 'tw:text-primary',
      error: 'tw:text-error',
      success: 'tw:text-success',
      'grey-lighten-2': 'tw:text-muted',
      'light-green-lighten-3': 'tw:text-success/70',
      default: 'tw:text-on-surface',
    })[statusColor.value ?? 'default'],
)
const statusIcon = computed<string>(() =>
  getIconForTaskStatus(props.task.status, props.task.isCurrent),
)

function onExpansionPanelToggle() {
  // Only expand when no text is selected
  if (globalThis.getSelection()?.toString() === '') {
    expanded.value = !expanded.value
  }
}

const canBeFollowed = computed<boolean>(() => {
  const category = getTaskStatusCategory(props.task.status)
  return (
    category !== TaskStatusCategory.Completed &&
    category !== TaskStatusCategory.Failed
  )
})

function toggleFollow(): void {
  if (props.isFollowed) {
    emit('unfollow', props.task.taskRunId)
  } else {
    emit('follow', props.task.taskRunId)
  }
}
</script>
