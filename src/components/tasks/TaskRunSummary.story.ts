import { defineComponent, h, ref } from 'vue'
import TaskRunSummary from './TaskRunSummary.vue'
import { TaskStatus, type TaskRun } from '@/lib/taskruns'
import { configManager } from '@/services/application-config'
import { useAvailableWorkflowsStore } from '@/stores/availableWorkflows'

const task: TaskRun = {
  taskRunId: 'task-run-1',
  workflowId: 'wf-forecast',
  fssId: 'fss-1',
  status: TaskStatus.Running,
  description: 'Morning forecast',
  timeZeroTimestamp: Date.UTC(2026, 0, 1, 6),
  dispatchTimestamp: Date.UTC(2026, 0, 1, 6, 5),
  completionTimestamp: null,
  userId: 'alice',
  isCurrent: false,
  outputStartTimestamp: Date.UTC(2026, 0, 1),
  outputEndTimestamp: Date.UTC(2026, 0, 3),
  whatIfScenario: null,
}

function seedWorkflows() {
  configManager.update({
    VITE_FEWS_WEBSERVICES_URL: `${window.location.origin}/test-fews`,
  })
  const store = useAvailableWorkflowsStore()
  const workflows = [
    {
      id: 'wf-forecast',
      name: 'Forecast workflow',
      description: 'Runs the forecast',
      expectedRuntimeSeconds: 600,
    },
  ]
  // The store fetches its workflows when it's created; seed after that fetch
  // so it doesn't overwrite them
  void store.waitForFetch().then(() => {
    store.workflows = workflows
  })
}

export const Collapsed = defineComponent(() => {
  seedWorkflows()
  const expanded = ref(false)
  const followed = ref(false)

  return () =>
    h('div', { style: 'width: 360px' }, [
      h(TaskRunSummary, {
        task,
        isFollowed: followed.value,
        expanded: expanded.value,
        'onUpdate:expanded': (value: boolean) => {
          expanded.value = value
        },
        onFollow: () => {
          followed.value = true
        },
        onUnfollow: () => {
          followed.value = false
        },
      }),
    ])
})
