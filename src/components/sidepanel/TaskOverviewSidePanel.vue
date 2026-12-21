<template>
  <div class="task-runs-panel tw:h-full">
    <div
      class="tw:flex tw:shrink-0 tw:flex-wrap tw:items-center tw:gap-2 tw:p-2"
    >
      <WorkflowFilterControl v-model="selectedWorkflowIds" />
      <TaskStatusFilterControl v-model="selectedTaskStatuses" />
      <CurrentUserFilterControl v-model="showCurrentUserOnly" />
      <UiSpacer />
      <PeriodFilterControl v-model="period" />
    </div>
    <div class="task-content" :aria-busy="isLoading">
      <div
        v-if="hasLoadedAtLeastOnce && sortedTasks.length === 0"
        class="tw:m-0 tw:p-4 tw:text-muted"
      >
        {{ t('workflow.noTasksAvailable') }}
      </div>

      <!-- Important to have item-height as it greatly improves performance -->
      <UiVirtualList
        v-else-if="hasLoadedAtLeastOnce"
        class="tw:overflow-y-auto tw:h-full"
        :aria-label="t('sidePanel.taskOverview')"
        :item-key="(task) => (isTaskRun(task) ? task.taskRunId : task.label)"
        :items="groupedTasks"
        :item-height="62"
      >
        <template #default="{ item: task }">
          <UiButton
            v-if="!isTaskRun(task)"
            class="tw:mx-2 tw:px-1"
            variant="text"
            :aria-expanded="isSectionExpanded(task.label)"
            :append-icon="
              isSectionExpanded(task.label)
                ? 'mdi-chevron-down'
                : 'mdi-chevron-right'
            "
            @click="toggleTaskSection(task.label)"
          >
            {{ task.label }}
          </UiButton>
          <div v-else class="tw:my-1 tw:mx-2">
            <TaskRunSummary
              :task="task"
              :key="task.taskRunId"
              :is-current-users-task="user.isCurrentUser(task.userId)"
              :is-followed="taskRunMonitor.isFollowed(task.taskRunId)"
              v-model:expanded="expandedItems[task.taskRunId]"
              @follow="taskRunMonitor.follow"
              @unfollow="taskRunMonitor.unfollow"
            />
          </div>
        </template>
      </UiVirtualList>
    </div>
    <UiDivider />
    <UiFooter>
      <div class="tw:truncate tw:text-muted">
        Last updated: {{ lastUpdatedString }}
      </div>
      <UiSpacer />
      <UiIconButton
        size="sm"
        tooltip
        icon="mdi-refresh"
        label="Refresh"
        :loading="isLoading"
        @click="refreshTaskRuns()"
      />
    </UiFooter>
  </div>
</template>

<script setup lang="ts">
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import UiButton from '@/components/ui/button/UiButton.vue'
import UiDivider from '@/components/ui/divider/UiDivider.vue'
import UiFooter from '@/components/ui/layout/UiFooter.vue'
import UiSpacer from '@/components/ui/layout/UiSpacer.vue'
import UiVirtualList from '@/components/ui/virtual/UiVirtualList.vue'

import { toDisplayLocaleString } from '@/lib/date/timeZone'
import type { TopologyNode } from '@deltares/fews-pi-requests'
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { RelativePeriod } from '@/lib/period'
import { sortTasks, isTaskRun, TaskStatus } from '@/lib/taskruns'

import { useCurrentUser } from '@/services/useCurrentUser'
import { useTasksRuns } from '@/services/useTasksRuns'

import { useAvailableWorkflowsStore } from '@/stores/availableWorkflows'
import { useTaskRunMonitorStore } from '@/stores/taskRunMonitor'

import CurrentUserFilterControl from '@/components/tasks/CurrentUserFilterControl.vue'
import PeriodFilterControl from '@/components/tasks/PeriodFilterControl.vue'
import TaskRunSummary from '@/components/tasks/TaskRunSummary.vue'
import TaskStatusFilterControl from '@/components/tasks/TaskStatusFilterControl.vue'
import WorkflowFilterControl from '@/components/tasks/WorkflowFilterControl.vue'

const { t } = useI18n()

interface Props {
  topologyNode?: TopologyNode
}
const props = defineProps<Props>()

const availableWorkflowsStore = useAvailableWorkflowsStore()
const taskRunMonitor = useTaskRunMonitorStore()

const user = useCurrentUser()

const selectedWorkflowIds = ref<string[]>(availableWorkflowsStore.workflowIds)
const expandedItems = ref<Record<string, boolean>>({})

const showCurrentUserOnly = ref(false)

// Set preferred workflow IDs for the running tasks menu, if this node has
// associated workflows.
watch(
  () => props.topologyNode,
  (node) => {
    const primaryWorkflowId = node?.workflowId ? [node.workflowId] : []
    const secondaryWorkflowIds =
      node?.secondaryWorkflows?.map(
        (workflow) => workflow.secondaryWorkflowId,
      ) ?? []
    // Note: this list of workflow IDs may be empty, in which case we have no
    //       preferred workflow.
    const preferredWorkflowIds = [...primaryWorkflowId, ...secondaryWorkflowIds]
    availableWorkflowsStore.setPreferredWorkflowIds(preferredWorkflowIds)

    if (preferredWorkflowIds.length > 0) {
      // If we have preferred workflow IDs, select them.
      selectedWorkflowIds.value = preferredWorkflowIds
    } else {
      // Otherwise, select all available workflows.
      selectedWorkflowIds.value = availableWorkflowsStore.workflowIds
    }
  },
  { immediate: true },
)

const allTaskStatuses = Object.values(TaskStatus)
const selectedTaskStatuses = ref<TaskStatus[]>(allTaskStatuses)
// Look 1 day back by default.
const period = ref<RelativePeriod | null>({
  startOffsetSeconds: -24 * 60 * 60,
  endOffsetSeconds: 0,
})

const selectedUserId = computed<string | null>(() => {
  if (!showCurrentUserOnly.value || !user.hasCurrentUser()) return null
  return user.preferredUsername.value
})
const {
  filteredTaskRuns,
  isLoading,
  lastUpdatedTimestamp,
  fetch: refreshTaskRuns,
} = useTasksRuns(period, selectedWorkflowIds, {
  statuses: selectedTaskStatuses,
  userId: selectedUserId,
})
const hasLoadedAtLeastOnce = computed<boolean>(
  () => lastUpdatedTimestamp.value !== null,
)

const sortedTasks = computed(() => filteredTaskRuns.value.toSorted(sortTasks))
const showCurrent = ref(true)
const showNonCurrent = ref(true)

const groupedTasks = computed(() => {
  const currentTasks = sortedTasks.value.filter((task) => task.isCurrent)
  const nonCurrentTasks = sortedTasks.value.filter((task) => !task.isCurrent)

  const result = []
  if (currentTasks.length) {
    result.push({ isHeader: true, label: 'Current' })
    if (showCurrent.value) {
      result.push(...currentTasks)
    }
  }
  if (nonCurrentTasks.length) {
    result.push({ isHeader: true, label: 'Non Current' })
    if (showNonCurrent.value) {
      result.push(...nonCurrentTasks)
    }
  }

  return result
})

function toggleTaskSection(label: string) {
  if (label === 'Current') {
    showCurrent.value = !showCurrent.value
  } else if (label === 'Non Current') {
    showNonCurrent.value = !showNonCurrent.value
  }
}

function isSectionExpanded(label: string) {
  return label === 'Current' ? showCurrent.value : showNonCurrent.value
}

const lastUpdatedString = computed<string>(() => {
  const lastUpdated = lastUpdatedTimestamp.value
  if (lastUpdated === null) return '—'
  return toDisplayLocaleString(lastUpdated)
})
</script>

<style scoped>
.task-runs-panel {
  display: grid;
  grid-template-rows: auto 1fr auto auto;
  height: 100%;
  overflow: hidden;
}

.task-content {
  overflow: hidden;
  position: relative;
}
</style>
