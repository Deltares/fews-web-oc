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
