<template>
  <UiCard
    tag="article"
    variant="outlined"
    class="tw:cursor-pointer"
    @click="onExpansionPanelToggle"
  >
    <Collapsible v-model:open="expanded">
      <div class="tw:flex tw:items-center tw:gap-2 tw:ps-2">
        <UiTooltip :text="statusString">
          <template #activator="{ props: trigger }">
            <span v-bind="trigger" class="tw:flex-none" :class="statusClass">
              <UiIcon :name="statusIcon" size="20px" />
            </span>
          </template>
        </UiTooltip>
        <span
          class="tw:flex-none tw:text-xs tw:text-muted tw:tabular-nums"
          :title="`T0: ${timeZeroString}`"
        >
          {{ shortTimeZeroString }}
        </span>
        <div
          class="tw:min-w-0 tw:flex-1 tw:py-1 tw:text-sm"
          :class="{ 'tw:wrap-anywhere': expanded }"
        >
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
          <div
            v-if="task.description"
            class="tw:truncate tw:text-xs tw:text-muted"
            :title="task.description"
          >
            {{ task.description }}
          </div>
        </div>
        <div class="tw:flex tw:flex-none tw:items-center">
          <span v-if="isCurrentUsersTask" :title="t('workflow.startedByMe')">
            <UiIcon
              name="mdi-account"
              size="sm"
              :label="t('workflow.startedByMe')"
            />
          </span>
          <UiIconButton
            v-if="canBeFollowed"
            :icon="isFollowed ? 'mdi-bell' : 'mdi-bell-off'"
            :label="
              t(isFollowed ? 'workflow.following' : 'workflow.notFollowing')
            "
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
      </div>
      <CollapsiblePanel>
        <div class="tw:p-2">
          <DataTable :tableData="tableData" />
          <template v-if="task.whatIfScenario">
            <hr class="tw:my-2 tw:border-border" />
            <WhatIfScenarioSummary
              :what-if-scenario="task.whatIfScenario"
              :num-columns="2"
            />
          </template>
        </div>
      </CollapsiblePanel>
    </Collapsible>
    <TaskRunProgress
      v-if="isRunning"
      :dispatch-timestamp="task.dispatchTimestamp"
      :expected-runtime-seconds="expectedRuntimeSeconds"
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
  getColorForTaskStatus,
  getIconForTaskStatus,
  getTaskStatusCategory,
  getTaskStatusLabelKey,
  TaskRun,
  TaskStatusCategory,
} from '@/lib/taskruns'
import {
  Collapsible,
  CollapsiblePanel,
  CollapsibleTrigger,
} from '@ui-sdk/vue/collapsible'
import { computed } from 'vue'
import TaskRunProgress from './TaskRunProgress.vue'
import DataTable from '@/components/general/DataTable.vue'
import { useTaskRunDetails } from '@/services/useTaskRunDetails'
import WhatIfScenarioSummary from './WhatIfScenarioSummary.vue'

import { useI18n } from 'vue-i18n'

const { t } = useI18n()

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

const {
  workflowTitle,
  whatIfTemplate,
  expectedRuntimeSeconds,
  isRunning,
  timeZeroString,
  shortTimeZeroString,
  tableData,
} = useTaskRunDetails(() => props.task)

const statusString = computed(() => t(getTaskStatusLabelKey(props.task.status)))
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
