import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, expect, test, vi } from 'vite-plus/test'
import { nextTick } from 'vue'

import { TaskStatus } from '@/lib/taskruns'
import { useWhatIfRunsStore, type WhatIfRun } from './whatIfRuns'

const monitor = await vi.hoisted(async () => {
  const { reactive } = await import('vue')
  return reactive({
    lookups: {} as Record<string, object>,
    taskRuns: [] as object[],
    unknownTaskRunIds: [] as string[],
    failingSince: undefined as number | undefined,
    watched: (() => []) as () => string[],
    followByTaskId: vi.fn(),
    watchTaskRuns(ids: () => string[]) {
      monitor.watched = ids
    },
  })
})
vi.mock('./taskRunMonitor', () => ({ useTaskRunMonitorStore: () => monitor }))

const kept = vi.hoisted(() => ({ runs: [] as unknown[] }))
vi.mock('@/services/useKeptForSession', async () => {
  const { ref } = await import('vue')
  return {
    useKeptForSession: (_name: string, read: (stored: unknown) => unknown) => ({
      value: ref(read(kept.runs)),
      isReady: ref(true),
    }),
  }
})

const run = (taskId: string, changes: Partial<WhatIfRun> = {}): WhatIfRun => ({
  taskId,
  name: taskId,
  workflowId: 'workflow',
  timeZeroTimestamp: 0,
  ...changes,
})
const answer = (taskRunId: string, status: TaskStatus) => ({
  taskRunId,
  status,
  dispatchTimestamp: 1,
  completionTimestamp: 2,
})
const ids = (runs: WhatIfRun[]) => runs.map(({ taskId }) => taskId)

beforeEach(() => {
  setActivePinia(createPinia())
  kept.runs = []
  Object.assign(monitor, {
    lookups: {},
    taskRuns: [],
    unknownTaskRunIds: [],
    failingSince: undefined,
  })
  monitor.followByTaskId.mockClear()
})

test('has the last three, newest first, and hidden ones apart', () => {
  const store = useWhatIfRunsStore()
  store.add(run('hidden', { isHidden: true }))
  store.setSent('h', 'hidden')
  for (const id of ['a', 'b', 'c', 'd']) store.add(run(id))
  expect(ids(store.rows)).toEqual(['d', 'c', 'b'])
  expect(ids(store.runs)).toEqual(['d', 'c', 'b', 'hidden'])
  store.remove('c')
  expect(ids(store.rows)).toEqual(['d', 'b'])
  expect(monitor.followByTaskId).toHaveBeenLastCalledWith('d', {
    name: 'd',
    timeZeroTimestamp: 0,
  })
})

test('follows a run until it has ended', async () => {
  const store = useWhatIfRunsStore()
  store.add(run('a'))
  store.setSent('values', 'a')
  expect(monitor.watched()).toEqual([])
  monitor.lookups.a = { taskRunId: 'run-a' }
  await nextTick()
  expect(monitor.watched()).toEqual(['run-a'])

  monitor.taskRuns = [answer('run-a', TaskStatus.Running)]
  await nextTick()
  expect(store.rows[0].status).toBe(TaskStatus.Running)
  expect(monitor.watched()).toEqual(['run-a'])

  monitor.taskRuns = [answer('run-a', TaskStatus.CompletePartlySuccessful)]
  await nextTick()
  expect(store.rows[0]).toMatchObject({
    status: TaskStatus.CompletePartlySuccessful,
    completionTimestamp: 2,
  })
  expect(monitor.watched()).toEqual([])
})

test('no answer is not a failure', async () => {
  const store = useWhatIfRunsStore()
  store.add(run('a'))
  store.setSent('values', 'a')
  monitor.lookups.a = { failingSince: 5 }
  await nextTick()
  expect(store.rows[0].status).toBeUndefined()
  expect(store.getFailingSince(store.rows[0])).toBe(5)

  monitor.lookups.a = { taskRunId: 'run-a' }
  monitor.failingSince = 7
  await nextTick()
  expect(store.getFailingSince(store.rows[0])).toBe(7)
  expect(store.isSent('values')).toBe(true)

  // What is known already does not change
  monitor.taskRuns = [answer('run-a', TaskStatus.Approved)]
  await nextTick()
  expect(store.getFailingSince(store.rows[0])).toBeUndefined()
})

test.each([
  ['failed', () => (monitor.lookups.a = { endStatus: TaskStatus.Failed })],
  [
    'cancelled',
    () => (monitor.lookups.a = { endStatus: TaskStatus.Terminated }),
  ],
  ['unknown', () => (monitor.lookups.a = { isUnknown: true })],
])('the same can be sent again when it was %s', async (_, end) => {
  const store = useWhatIfRunsStore()
  store.add(run('a'))
  store.setSent('values', 'a')
  expect(store.isSent('values')).toBe(true)
  expect(store.isSent('other')).toBe(false)
  end()
  await nextTick()
  expect(store.isSent('values')).toBe(false)
})

test('an older run that fails does not free the values of the last one', async () => {
  const store = useWhatIfRunsStore()
  store.add(run('a'))
  store.setSent('values', 'a')
  store.add(run('b'))
  store.setSent('values', 'b')
  monitor.lookups.a = { endStatus: TaskStatus.Failed }
  await nextTick()
  expect(store.isSent('values')).toBe(true)
})

test('asks once after a reload whether FEWS still has the runs', async () => {
  const ended = { status: TaskStatus.Approved }
  kept.runs = [
    run('a', { taskRunId: 'run-a', ...ended }),
    run('b', { taskRunId: 'run-b', ...ended }),
    'not a run',
  ]
  const store = useWhatIfRunsStore()
  expect(monitor.watched()).toEqual(['run-a', 'run-b'])

  monitor.taskRuns = [answer('run-a', TaskStatus.Approved)]
  await nextTick()
  expect(monitor.watched()).toEqual(['run-b'])

  monitor.unknownTaskRunIds = ['run-b']
  await nextTick()
  expect(monitor.watched()).toEqual([])
  expect(store.rows.map(({ status }) => status)).toEqual([
    TaskStatus.Approved,
    'unknown',
  ])
})

test('a run that was removed from the list still frees its values', async () => {
  const store = useWhatIfRunsStore()
  store.add(run('a'))
  store.setSent('values', 'a')
  store.remove('a')
  expect(store.rows).toEqual([])
  expect(store.isSent('values')).toBe(true)
  monitor.lookups.a = { endStatus: TaskStatus.Failed }
  await nextTick()
  expect(store.isSent('values')).toBe(false)
})

test('a run that turns up again goes on', async () => {
  const store = useWhatIfRunsStore()
  store.add(run('a', { taskRunId: 'run-a' }))
  monitor.unknownTaskRunIds = ['run-a']
  await nextTick()
  expect(store.rows[0].status).toBe('unknown')
  expect(monitor.watched()).toEqual([])

  // It goes along with the question for another one
  store.add(run('b', { taskRunId: 'run-b' }))
  expect(monitor.watched()).toEqual(['run-b', 'run-a'])
  monitor.unknownTaskRunIds = []
  monitor.taskRuns = [answer('run-a', TaskStatus.Running)]
  await nextTick()
  expect(store.rows[1].status).toBe(TaskStatus.Running)
})

test('knows what is being sent, also for another form', () => {
  const store = useWhatIfRunsStore()
  store.startSending('values')
  expect(store.isSending('values')).toBe(true)
  store.endSending('values')
  expect(store.isSending('values')).toBe(false)
})

test.each([false, true])(
  'a run that turns up again locks its values again, removed: %s',
  async (isRemoved) => {
    const store = useWhatIfRunsStore()
    store.setSent('values', 'a')
    store.add(run('a', { taskRunId: 'run-a' }))
    monitor.unknownTaskRunIds = ['run-a']
    await nextTick()
    expect(store.isSent('values')).toBe(false)
    if (isRemoved) store.remove('a')

    monitor.unknownTaskRunIds = []
    monitor.taskRuns = [answer('run-a', TaskStatus.Running)]
    await nextTick()
    expect(store.isSent('values')).toBe(true)
    expect(store.rows).toHaveLength(isRemoved ? 0 : 1)
  },
)

test('a failed run that is removed does not lock its values', async () => {
  const store = useWhatIfRunsStore()
  store.setSent('values', 'a')
  store.add(run('a'))
  monitor.lookups.a = { endStatus: TaskStatus.Failed }
  await nextTick()
  store.remove('a')
  expect(store.runs).toEqual([])
  expect(store.isSent('values')).toBe(false)
})
