import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, expect, it, vi } from 'vite-plus/test'
import { nextTick, watch } from 'vue'
import { TaskStatus, type TaskRun } from '@/lib/taskruns'
import { useTaskRunsStore } from '@/stores/taskRuns'

const run = (taskRunId: string, overrides: Partial<TaskRun> = {}): TaskRun => ({
  taskRunId,
  workflowId: 'coastal',
  fssId: null,
  status: TaskStatus.CompletePartlySuccessful,
  description: null,
  timeZeroTimestamp: 1,
  dispatchTimestamp: 1,
  completionTimestamp: null,
  userId: null,
  isCurrent: true,
  outputStartTimestamp: null,
  outputEndTimestamp: null,
  whatIfScenario: null,
  ...overrides,
})

beforeEach(() => setActivePinia(createPinia()))

it('renews a picked run when newer information about it comes', () => {
  const store = useTaskRunsStore()
  const scenario = { id: 'scenario' } as TaskRun['whatIfScenario']
  store.toggleTaskRun(run('a', { whatIfScenario: scenario }))

  store.renewTaskRuns([
    run('a', { isCurrent: false, status: TaskStatus.Approved }),
    run('not-picked'),
  ])

  expect(store.selectedTaskRuns).toHaveLength(1)
  expect(store.getTaskRunById('a')).toMatchObject({
    isCurrent: false,
    status: TaskStatus.Approved,
    // Not asked for with every request
    whatIfScenario: scenario,
  })
})

it('changes nothing when a refresh says the same', async () => {
  const store = useTaskRunsStore()
  store.toggleTaskRun(run('a'))
  const picked = vi.fn()
  const ids = vi.fn()
  watch(() => store.sortedSelectedTaskRuns, picked)
  watch(() => store.selectedTaskRunIds, ids)

  store.renewTaskRuns([run('a')])
  await nextTick()
  expect(picked).not.toHaveBeenCalled()

  // A renewed run, but the same picks: the charts have nothing to ask
  store.renewTaskRuns([run('a', { isCurrent: false })])
  await nextTick()
  expect(picked).toHaveBeenCalledTimes(1)
  expect(ids).not.toHaveBeenCalled()
})
