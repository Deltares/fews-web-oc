<template>
  <div class="non-current-data__panel">
    <div class="tw:flex tw:p-2 tw:gap-2 tw:items-center">
      <div class="tw:grow" />
      <PeriodFilterControl v-model="period" />
    </div>
    <div class="non-current-data__content">
      <p v-if="sortedTasks.length === 0">
        No tasks with data to visualize for this display.
      </p>
      <!-- Important to have item-height as it greatly improves performance -->
      <UiVirtualList
        v-else
        height="100%"
        aria-label="Forecasts"
        :item-key="(task) => (isTaskRun(task) ? task.taskRunId : task.label)"
        :items="groupedTasks"
        :item-height="75"
      >
        <template #default="{ item: task }">
          <UiButton
            v-if="!isTaskRun(task)"
            class="tw:mx-2 tw:px-1 tw:self-start"
            variant="text"
            :append-icon="getTaskSectionIcon(task.label)"
            @click="toggleTaskSection(task.label)"
          >
            {{ formatSectionLabel(task.label) }}
          </UiButton>
          <div v-else class="tw:my-1 tw:mx-2">
            <ForecastSummary
              :task="task"
              :canVisualize="true"
              :startTime="outputStartTime"
              :endTime="outputEndTime"
              :is-current-users-task="user.isCurrentUser(task.userId)"
              :key="task.taskRunId"
              v-model:expanded="expandedItems[task.taskRunId]"
            />
          </div>
        </template>
      </UiVirtualList>
    </div>
    <UiDivider />
    <footer class="tw:flex tw:items-center tw:p-2">
      <div class="tw:ms-3">Last updated: {{ lastUpdatedString }}</div>
      <div class="tw:grow" />
      <UiIconButton
        size="sm"
        label="Refresh forecasts"
        variant="text"
        icon="mdi-refresh"
        :loading="isLoading"
        @click="refreshTaskRuns()"
      />
    </footer>
  </div>
</template>
<script setup lang="ts">
import UiVirtualList from '@/components/ui/virtual/UiVirtualList.vue'
import UiDivider from '@/components/ui/divider/UiDivider.vue'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import UiButton from '@/components/ui/button/UiButton.vue'
import { toDisplayLocaleString } from '@/lib/date/timeZone'
import { computed, ref, watch } from 'vue'

import { RelativePeriod } from '@/lib/period'
import { sortTasks, isTaskRun } from '@/lib/taskruns'

import { useCurrentUser } from '@/services/useCurrentUser'
import { useTasksRuns } from '@/services/useTasksRuns'

import { useAvailableWorkflowsStore } from '@/stores/availableWorkflows'

import ForecastSummary from './ForecastSummary.vue'
import PeriodFilterControl from '@/components/tasks/PeriodFilterControl.vue'
import { TaskStatus, type TopologyNode } from '@deltares/fews-pi-requests'
import { useTaskRunsStore } from '@/stores/taskRuns'

interface Props {
  topologyNode?: TopologyNode
}

const props = withDefaults(defineProps<Props>(), {})

const availableWorkflowsStore = useAvailableWorkflowsStore()
const taskRunsStore = useTaskRunsStore()
const user = useCurrentUser()

const expandedItems = ref<Record<string, boolean>>({})

// Look 1 day back by default.
const period = ref<RelativePeriod | null>({
  startOffsetSeconds: -24 * 60 * 60,
  endOffsetSeconds: 0,
})

const {
  filteredTaskRuns,
  isLoading,
  lastUpdatedTimestamp,
  outputStartTime,
  outputEndTime,
  fetch: refreshTaskRuns,
} = useTasksRuns(period, availableWorkflowsStore.workflowIds, {
  topologyNodeId: () => props.topologyNode?.id,
  taskRunStatusIds: [
    TaskStatus.A, // Complete
    TaskStatus.B, // Partly Complete
    TaskStatus.C, // Complete
    TaskStatus.D, // Partly Successful
  ],
})

const sortedTasks = computed(() => filteredTaskRuns.value.toSorted(sortTasks))

const showCurrent = ref(true)
const showNonCurrent = ref(true)

const currentTasks = computed(() =>
  sortedTasks.value.filter((task) => task.isCurrent),
)

watch(
  currentTasks,
  (newCurrentTasks) => {
    taskRunsStore.setCurrentTaskRuns(newCurrentTasks)
  },
  { immediate: true },
)

const groupedTasks = computed(() => {
  const nonCurrentTasks = sortedTasks.value.filter((task) => !task.isCurrent)

  const result = []
  if (currentTasks.value.length) {
    result.push({ isHeader: true, label: 'Current' })
    if (showCurrent.value) {
      result.push(...currentTasks.value)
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

function getTaskSectionIcon(label: string) {
  if (label === 'Current') {
    return showCurrent.value ? 'mdi-chevron-down' : 'mdi-chevron-right'
  } else if (label === 'Non Current') {
    return showNonCurrent.value ? 'mdi-chevron-down' : 'mdi-chevron-right'
  }
  return ''
}

function formatSectionLabel(label: string) {
  if (label === 'Current') {
    return 'Current (default view)'
  }
  return label
}

const lastUpdatedString = computed<string>(() => {
  const lastUpdated = lastUpdatedTimestamp.value
  if (lastUpdated === null) return '—'
  return toDisplayLocaleString(lastUpdated)
})
</script>

<style scoped>
.non-current-data__panel {
  display: grid;
  grid-template-rows: auto 1fr auto auto;
  height: 100%;
  overflow: hidden;
}

.non-current-data__content {
  overflow: hidden;
  position: relative;
}
</style>
