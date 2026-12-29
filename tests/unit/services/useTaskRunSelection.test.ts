import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, expect, it } from 'vite-plus/test'
import { nextTick, ref } from 'vue'
import type { TaskRun } from '@/lib/taskruns'
import { useTaskRunSelection } from '@/services/useTaskRunSelection'
import { useTaskRunsStore } from '@/stores/taskRuns'

const run = (taskRunId: string, timeZeroTimestamp: number) =>
  ({
    taskRunId,
    timeZeroTimestamp,
    dispatchTimestamp: null,
    workflowId: taskRunId,
  }) as TaskRun

beforeEach(() => setActivePinia(createPinia()))

it('takes the first run that is picked, and another when it goes', async () => {
  const taskRunId = ref<string>()
  useTaskRunSelection(taskRunId)
  const store = useTaskRunsStore()

  store.selectedTaskRuns = [run('a', 1)]
  await nextTick()
  expect(taskRunId.value).toBe('a')

  store.selectedTaskRuns = [run('b', 1)]
  await nextTick()
  expect(taskRunId.value).toBe('b')

  store.selectedTaskRuns = []
  await nextTick()
  expect(taskRunId.value).toBeUndefined()
})

it('switches off, and on again with the same run', () => {
  const taskRunId = ref<string>()
  useTaskRunsStore().selectedTaskRuns = [run('a', 1), run('b', 2)]
  const { toggleTaskRun } = useTaskRunSelection(taskRunId)

  toggleTaskRun()
  expect(taskRunId.value).toBeDefined()
  for (const id of ['a', 'b']) {
    taskRunId.value = id
    toggleTaskRun()
    expect(taskRunId.value).toBeUndefined()
    toggleTaskRun()
    expect(taskRunId.value).toBe(id)
  }
})

it('stays on a current run that was chosen while runs are picked', async () => {
  const taskRunId = ref<string>()
  useTaskRunSelection(taskRunId)
  const store = useTaskRunsStore()
  store.selectedTaskRuns = [run('a', 1)]
  await nextTick()

  taskRunId.value = 'current'
  await nextTick()
  for (const picks of [[run('a', 1), run('b', 2)], [run('b', 2)]]) {
    store.selectedTaskRuns = picks
    await nextTick()
    expect(taskRunId.value).toBe('current')
  }
  // Without picks there is no control to leave that run with
  store.selectedTaskRuns = []
  await nextTick()
  expect(taskRunId.value).toBeUndefined()
})

it('follows a pick that is replaced in one step, unless it is off', async () => {
  const taskRunId = ref<string>()
  const { toggleTaskRun } = useTaskRunSelection(taskRunId)
  const store = useTaskRunsStore()
  store.selectedTaskRuns = [run('a', 1), run('b', 2)]
  await nextTick()

  taskRunId.value = 'b'
  store.selectedTaskRuns = [run('a', 1), run('c', 3)]
  await nextTick()
  expect(taskRunId.value).toBe('a')

  toggleTaskRun()
  store.selectedTaskRuns = [run('d', 1)]
  await nextTick()
  expect(taskRunId.value).toBeUndefined()
})
