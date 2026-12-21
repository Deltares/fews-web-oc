import { TaskStatus, type TaskRun } from '@/lib/taskruns'
import { configManager } from '@/services/application-config'
import { useAvailableWorkflowsStore } from '@/stores/availableWorkflows'

export function storyTaskRun(overrides: Partial<TaskRun> = {}): TaskRun {
  return {
    taskRunId: 'task-run-1',
    workflowId: 'wf-forecast',
    fssId: 'fss-1',
    status: TaskStatus.CompletedFullySuccessful,
    description: 'Morning forecast',
    timeZeroTimestamp: Date.UTC(2026, 0, 1, 6),
    dispatchTimestamp: Date.UTC(2026, 0, 1, 6, 5),
    completionTimestamp: Date.UTC(2026, 0, 1, 6, 15),
    userId: 'alice',
    isCurrent: false,
    outputStartTimestamp: Date.UTC(2026, 0, 1),
    outputEndTimestamp: Date.UTC(2026, 0, 3),
    whatIfScenario: null,
    ...overrides,
  }
}

export function seedStoryWorkflows() {
  configManager.update({
    VITE_FEWS_WEBSERVICES_URL: `${window.location.origin}/test-fews`,
  })
  const store = useAvailableWorkflowsStore()
  // The store fetches its workflows when it's created; seed after that fetch
  // so it doesn't overwrite them
  void store.waitForFetch().then(() => {
    store.workflows = [
      {
        id: 'wf-forecast',
        name: 'Forecast workflow',
        description: 'Runs the forecast',
        expectedRuntimeSeconds: 600,
      },
    ]
  })
}
