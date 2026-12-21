import { defineComponent, h } from 'vue'
import TaskRunItem from './TaskRunItem.vue'
import { TaskStatus, type TaskRun } from '@/lib/taskruns'

const taskRun: TaskRun = {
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
}

export const Collapsed = defineComponent(
  () => () =>
    h('div', { style: 'width: 720px' }, [
      h(TaskRunItem, {
        title: 'Forecast workflow',
        entryTime: '2026-01-01T06:15:00Z',
        taskRun,
        logs: [],
      }),
    ]),
)
