import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, expect, it, vi } from 'vite-plus/test'
import { effectScope, nextTick, ref } from 'vue'
import type { TaskRun } from '@/lib/taskruns'
import { useTaskRunSelection } from '@/services/useTaskRunSelection'
import { useMapRunsStore } from '@/stores/mapRuns'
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

const current = (taskRunId: string, workflowId: string) =>
  ({ ...run(taskRunId, 9), workflowId, isCurrent: true }) as TaskRun

it('goes back to a chosen current run, not to a pick', async () => {
  const taskRunId = ref<string>()
  const { toggleTaskRun } = useTaskRunSelection(taskRunId)
  const store = useTaskRunsStore()
  store.setCurrentTaskRuns([current('now', 'wf')])
  store.selectedTaskRuns = [run('a', 1)]
  await nextTick()

  taskRunId.value = 'now'
  toggleTaskRun()
  toggleTaskRun()
  expect(taskRunId.value).toBe('now')

  // Replaced while it was off
  toggleTaskRun()
  store.setCurrentTaskRuns([current('newer', 'wf')])
  toggleTaskRun()
  expect(taskRunId.value).toBe('newer')
})

it('lets the panel choose the run, for as long as the map is there', () => {
  const taskRunId = ref<string>()
  const onPickCurrent = vi.fn()
  const scope = effectScope()
  scope.run(() => useTaskRunSelection(taskRunId, { onPickCurrent }))
  const maps = useMapRunsStore()
  const store = useTaskRunsStore()
  store.setCurrentTaskRuns([current('now', 'wf')])
  store.selectedTaskRuns = [run('a', 1)]
  expect(maps.hasMap).toBe(true)

  maps.select('a')
  expect(taskRunId.value).toBe('a')
  expect([...maps.shownIds]).toEqual(['a'])
  expect(onPickCurrent).not.toHaveBeenCalled()

  maps.select('now')
  expect(onPickCurrent).toHaveBeenCalledOnce()

  scope.stop()
  expect(maps.hasMap).toBe(false)
})

it('keeps the current run that was chosen when a newer one is current', async () => {
  const taskRunId = ref<string>()
  const { toggleTaskRun } = useTaskRunSelection(taskRunId)
  const store = useTaskRunsStore()
  store.setCurrentTaskRuns([current('now', 'wf')])
  store.selectedTaskRuns = [run('a', 1)]
  await nextTick()
  // As the select in the toolbar does
  taskRunId.value = 'now'

  store.setCurrentTaskRuns([current('newer', 'wf')])
  await nextTick()
  expect(taskRunId.value).toBe('now')
  // The map can still name it, as a run that is not current
  expect(store.getTaskRunById('now')).toMatchObject({ isCurrent: false })

  toggleTaskRun()
  toggleTaskRun()
  expect(taskRunId.value).toBe('newer')
})

it('takes over what a later answer says of a chosen current run', () => {
  const taskRunId = ref<string>()
  useTaskRunSelection(taskRunId)
  const store = useTaskRunsStore()
  store.setCurrentTaskRuns([current('now', 'wf')])
  taskRunId.value = 'now'
  store.setCurrentTaskRuns([])

  store.renewTaskRuns([{ ...current('now', 'wf'), isCurrent: false }])
  expect(store.getTaskRunById('now')).toMatchObject({ isCurrent: false })
})

it('goes back to a current run that it only learned of later', () => {
  const taskRunId = ref<string | undefined>('now')
  const store = useTaskRunsStore()
  store.selectedTaskRuns = [run('a', 1)]
  const { toggleTaskRun } = useTaskRunSelection(taskRunId)
  store.setCurrentTaskRuns([current('now', 'wf')])

  toggleTaskRun()
  toggleTaskRun()
  expect(taskRunId.value).toBe('now')
})

it('does not go by itself to a pick that leaves the maps', async () => {
  const taskRunId = ref<string>()
  useTaskRunSelection(taskRunId)
  const store = useTaskRunsStore()

  store.toggleTaskRun(run('quiet', 1), { leaveMaps: true })
  await nextTick()
  expect(taskRunId.value).toBeUndefined()

  // The first tick after it moves the map, as without it
  store.toggleTaskRun(run('a', 2))
  await nextTick()
  expect(taskRunId.value).toBe('a')

  // And the map does not go to the other one when that goes
  store.toggleTaskRun(run('a', 2))
  await nextTick()
  expect(taskRunId.value).toBeUndefined()

  // Without picks the map follows the current run, also when one was chosen
  taskRunId.value = 'current'
  store.toggleTaskRun(run('quiet', 1))
  await nextTick()
  expect(taskRunId.value).toBeUndefined()
})

it.each(['quiet', 'current'])(
  'stays on the %s run that the user put it on at a first tick',
  async (chosen) => {
    const taskRunId = ref<string>()
    useTaskRunSelection(taskRunId)
    const store = useTaskRunsStore()
    store.toggleTaskRun(run('quiet', 1), { leaveMaps: true })
    await nextTick()
    taskRunId.value = chosen
    store.toggleTaskRun(run('a', 2))
    await nextTick()
    expect(taskRunId.value).toBe(chosen)

    store.clearSelectedTaskRuns()
    await nextTick()
    expect(taskRunId.value).toBeUndefined()
  },
)
