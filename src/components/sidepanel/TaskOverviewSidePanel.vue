<template>
  <div class="task-runs-panel tw:h-full">
    <div
      class="tw:flex tw:shrink-0 tw:flex-wrap tw:items-center tw:gap-1 tw:p-2"
    >
      <WorkflowFilterControl v-model="selectedWorkflowIds" />
      <TaskStatusFilterControl v-model="selectedTaskStatuses" />
      <CurrentUserFilterControl v-model="showCurrentUserOnly" />
      <PeriodFilterControl v-model="period" />
    </div>
    <StatusUnavailable class="tw:mx-2 tw:mb-1" :messages="unavailable" />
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
        ref="taskList"
        class="tw:overflow-y-auto tw:h-full"
        :class="{ 'tw:ps-4': hasMarks }"
        :aria-label="t('sidePanel.taskOverview')"
        :item-key="(task) => (isTaskRun(task) ? task.taskRunId : task.label)"
        :items="groupedTasks"
        :item-height="42"
      >
        <template #default="{ item: task }">
          <UiButton
            v-if="!isTaskRun(task)"
            class="tw:mx-2 tw:px-1 tw:self-start"
            variant="text"
            :aria-expanded="task.expanded"
            :append-icon="
              task.expanded ? 'mdi-chevron-down' : 'mdi-chevron-right'
            "
            @click="toggleTaskSection(task.label)"
          >
            {{
              t(
                task.label === 'Current'
                  ? 'workflow.current'
                  : 'workflow.nonCurrent',
              )
            }}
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
      <!-- They take 24px, of which the margin of the rows is 8 -->
      <UiScrollMarks
        v-model:shown="hasMarks"
        :aria-label="t('workflow.marks.tasks')"
        :sections="taskSections"
        :list="taskList"
      />
    </div>
    <PanelRefreshFooter
      :timestamp="lastUpdatedTimestamp"
      :loading="isLoading"
      @refresh="refreshTaskRuns()"
    />
  </div>
</template>

<script setup lang="ts">
import UiButton from '@/components/ui/button/UiButton.vue'
import PanelRefreshFooter from '@/components/sidepanel/PanelRefreshFooter.vue'
import { UiScrollMarks } from '@/components/ui/scroll-marks'
import UiVirtualList from '@/components/ui/virtual/UiVirtualList.vue'

import type { TopologyNode } from '@deltares/fews-pi-requests'
import { computed, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { RelativePeriod } from '@/lib/period'
import { useTaskSections } from '@/services/useTasksRuns/useTaskSections'
import { sortTasks, isTaskRun, TaskStatus } from '@/lib/taskruns'

import { useCurrentUser } from '@/services/useCurrentUser'
import { useTasksRuns } from '@/services/useTasksRuns'
import { useUnavailableText } from '@/services/useSidePanelStatus/unavailableText'

import { useAvailableWorkflowsStore } from '@/stores/availableWorkflows'
import {
  FAILED_TASKS_PERIOD_HOURS,
  useFailedTasksStore,
} from '@/stores/failedTasks'
import { useTaskRunMonitorStore } from '@/stores/taskRunMonitor'
import { useTaskRunsStore } from '@/stores/taskRuns'

import CurrentUserFilterControl from '@/components/tasks/CurrentUserFilterControl.vue'
import PeriodFilterControl from '@/components/tasks/PeriodFilterControl.vue'
import TaskRunSummary from '@/components/tasks/TaskRunSummary.vue'
import { useTaskMarks } from '@/components/tasks/useTaskMarks'
import TaskStatusFilterControl from '@/components/tasks/TaskStatusFilterControl.vue'
import WorkflowFilterControl from '@/components/tasks/WorkflowFilterControl.vue'
import StatusUnavailable from '@/components/sidepanel/StatusUnavailable.vue'

const { t } = useI18n()

interface Props {
  topologyNode?: TopologyNode
  /** A task run to open with, expanded */
  shownRun?: { taskRunId: string; workflowId: string }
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

// The run someone asked for, also when its workflow is not one of this node
watch(
  () => props.shownRun,
  (run) => {
    if (!run) return
    expandedItems.value = { [run.taskRunId]: true }
    if (!selectedWorkflowIds.value.includes(run.workflowId)) {
      selectedWorkflowIds.value = [...selectedWorkflowIds.value, run.workflowId]
    }
  },
  { immediate: true },
)

// The list of workflows can arrive late. Select them all then, unless the
// selection is no longer the whole list as it was.
watch(
  () => availableWorkflowsStore.workflowIds,
  (ids, previous) => {
    const selected = selectedWorkflowIds.value
    const hadAll =
      selected.length === previous.length &&
      previous.every((id) => selected.includes(id))
    if (hadAll) selectedWorkflowIds.value = ids
  },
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
  allTaskRuns,
  error,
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

const taskRunsStore = useTaskRunsStore()
// Of the picked runs among them
watch(allTaskRuns, (runs) => taskRunsStore.renewTaskRuns(runs))

const failedTasks = useFailedTasksStore()
const unavailableText = useUnavailableText()
const unavailable = computed(() =>
  unavailableText('task', failedTasks.failure?.since),
)
// The requests of this panel also serve the count on its button, when they
// cover its period
const coversCount = computed(() => {
  const start = period.value?.startOffsetSeconds
  return start === undefined || start <= -FAILED_TASKS_PERIOD_HOURS * 60 * 60
})
failedTasks.open(coversCount.value)
watch([allTaskRuns, lastUpdatedTimestamp], () => {
  if (coversCount.value) failedTasks.report(allTaskRuns.value)
  else failedTasks.reportSuccess()
})
watch(error, (value) => {
  if (value) failedTasks.reportFailure(value)
})
// Seeing the panel is seeing the failures it shows, not those it filters out
const seenRuns = computed(() => {
  const shown = new Set(filteredTaskRuns.value.map((run) => run.taskRunId))
  return failedTasks.failedRuns.filter((run) => shown.has(run.taskRunId))
})
watch(seenRuns, (runs) => failedTasks.markSeen(runs), { immediate: true })

const sortedTasks = computed(() => filteredTaskRuns.value.toSorted(sortTasks))
const { groupedTasks, toggleTaskSection } = useTaskSections(sortedTasks)
const taskSections = useTaskMarks(groupedTasks)
const hasMarks = ref<boolean>()

const taskList = useTemplateRef('taskList')
const shownRunIndex = computed(() =>
  groupedTasks.value.findIndex(
    (task) => isTaskRun(task) && task.taskRunId === props.shownRun?.taskRunId,
  ),
)
// Once, as the user can have scrolled when the list is asked again
watch(
  [() => props.shownRun, () => shownRunIndex.value >= 0],
  ([run, isListed]) => {
    if (run && isListed) taskList.value?.scrollToIndex(shownRunIndex.value)
  },
  { flush: 'post' },
)
</script>

<style scoped>
.task-runs-panel {
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
}

.task-content {
  flex: 1;
  min-height: 0;
  overflow: hidden;
  position: relative;
}
</style>
