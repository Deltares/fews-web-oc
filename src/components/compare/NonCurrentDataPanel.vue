<template>
  <div class="non-current-data__panel">
    <div
      class="tw:flex tw:shrink-0 tw:flex-wrap tw:items-center tw:gap-2 tw:p-2"
    >
      <PeriodFilterControl v-model="period" />
    </div>
    <div class="non-current-data__content">
      <p
        v-if="lastUpdatedTimestamp !== null && sortedTasks.length === 0"
        class="tw:m-0 tw:p-4 tw:text-muted"
      >
        {{ t('workflow.noTasksToVisualize') }}
      </p>
      <!-- Important to have item-height as it greatly improves performance -->
      <UiVirtualList
        v-else
        height="100%"
        :aria-label="t('workflow.forecasts')"
        :item-key="(task) => (isTaskRun(task) ? task.taskRunId : task.label)"
        :items="groupedTasks"
        :item-height="48"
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
                  ? 'workflow.currentDefaultView'
                  : 'workflow.nonCurrent',
              )
            }}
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
    <PanelRefreshFooter
      :timestamp="lastUpdatedTimestamp"
      :loading="isLoading"
      :label="t('sidePanel.refreshForecasts')"
      @refresh="refreshTaskRuns()"
    />
  </div>
</template>
<script setup lang="ts">
import UiVirtualList from '@/components/ui/virtual/UiVirtualList.vue'
import PanelRefreshFooter from '@/components/sidepanel/PanelRefreshFooter.vue'
import UiButton from '@/components/ui/button/UiButton.vue'
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { RelativePeriod } from '@/lib/period'
import { useTaskSections } from '@/services/useTasksRuns/useTaskSections'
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

const { t } = useI18n()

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

const { currentTasks, groupedTasks, toggleTaskSection } =
  useTaskSections(sortedTasks)

watch(
  currentTasks,
  (newCurrentTasks) => {
    taskRunsStore.setCurrentTaskRuns(newCurrentTasks)
  },
  { immediate: true },
)
</script>

<style scoped>
.non-current-data__panel {
  display: grid;
  grid-template-rows: auto minmax(0, 1fr) auto;
  height: 100%;
  overflow: hidden;
}

.non-current-data__content {
  overflow: hidden;
  position: relative;
}
</style>
