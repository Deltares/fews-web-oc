// @vitest-environment jsdom
import { nextTick, ref } from 'vue'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import {
  PiWebserviceProvider,
  type TaskRun as FewsPiTaskRun,
  type TaskRunsResponse,
} from '@deltares/fews-pi-requests'
import {
  provideHostRefreshContext,
  provideHostWebserviceContext,
  type HostRefreshContext,
  type HostWebserviceContext,
} from '@deltares/fews-web-oc-composables'
import { configManager } from '@/services/application-config'
import { TaskStatus } from '@/lib/taskruns'
import { authenticationManager } from '@/services/authentication/AuthenticationManager'
import { useAlertsStore } from './alerts'
import { useTaskRunMonitorStore } from './taskRunMonitor'

vi.mock('vue-i18n', async (importOriginal) => {
  const actual = await importOriginal<typeof import('vue-i18n')>()
  return {
    ...actual,
    useI18n: () => ({
      t: (key: string) => key,
    }),
  }
})

vi.mock('@/lib/workflows', () => ({
  fetchWorkflowsWithExpectedRunTime: vi.fn().mockResolvedValue([
    {
      id: 'wf-1',
      name: 'Forecast workflow',
    },
  ]),
}))

type PiniaWithScope = Pinia & { _e: { stop: () => void } }

let pinia: PiniaWithScope | null = null

function createRawTaskRun(
  overrides: Partial<FewsPiTaskRun> = {},
): FewsPiTaskRun {
  return {
    id: 'run-1',
    forecast: true,
    current: true,
    status: 'completed fully successful',
    workflowId: 'wf-1',
    time0: '2026-01-02T03:00:00Z',
    dispatchTime: '2026-01-02T03:05:00Z',
    completionTime: '2026-01-02T03:10:00Z',
    outputStartTime: '2026-01-02T00:00:00Z',
    outputEndTime: '2026-01-03T00:00:00Z',
    description: 'Forecast run',
    user: 'alice',
    fssId: 'fss-1',
    topologyAssociations: { layerIds: [] },
    ...overrides,
  }
}

function createTaskRunsResponse(taskRuns: FewsPiTaskRun[]): TaskRunsResponse {
  return {
    draw: 1,
    recordsTotal: taskRuns.length,
    recordsFiltered: taskRuns.length,
    taskRuns,
  }
}

async function flushPromises(): Promise<void> {
  await Promise.resolve()
  await Promise.resolve()
  await nextTick()
  await Promise.resolve()
}

beforeEach(() => {
  vi.spyOn(configManager, 'get').mockReturnValue(
    'https://example.test/fewswebservices',
  )
  provideHostWebserviceContext({
    getBaseUrl: () => 'https://example.test/fewswebservices',
    getAuthorizationHeaders: async () => new Headers(),
  })
  provideHostRefreshContext({
    systemTick: ref(undefined),
  })
  pinia = createPinia() as PiniaWithScope
  setActivePinia(pinia)
})

afterEach(() => {
  pinia?._e.stop()
  pinia = null
  provideHostWebserviceContext(null as unknown as HostWebserviceContext)
  provideHostRefreshContext(null as unknown as HostRefreshContext)
  sessionStorage.clear()
  authenticationManager.userManager = undefined as never
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('useTaskRunMonitorStore', () => {
  it('skips task run requests when no taskRunIds are monitored', async () => {
    const getTaskRunsSpy = vi.spyOn(
      PiWebserviceProvider.prototype,
      'getTaskRuns',
    )

    useTaskRunMonitorStore()
    await flushPromises()

    expect(getTaskRunsSpy).not.toHaveBeenCalled()
  })

  it('fetches followed task runs, raises an alert on completion, and unfollows', async () => {
    const getTaskRunsSpy = vi
      .spyOn(PiWebserviceProvider.prototype, 'getTaskRuns')
      .mockResolvedValue(
        createTaskRunsResponse([createRawTaskRun({ id: 'run-42' })]),
      )

    const alertsStore = useAlertsStore()
    const monitorStore = useTaskRunMonitorStore()

    await flushPromises()
    expect(getTaskRunsSpy).not.toHaveBeenCalled()

    monitorStore.follow('run-42')
    await flushPromises()

    expect(getTaskRunsSpy).toHaveBeenCalledTimes(1)
    expect(alertsStore.alerts).toHaveLength(1)
    expect(alertsStore.alerts[0].type).toBe('success')
    expect(monitorStore.isFollowed('run-42')).toBe(false)
  })

  it('keeps polling a followed task run that has not finished', async () => {
    vi.useFakeTimers()
    const getTaskRunsSpy = vi
      .spyOn(PiWebserviceProvider.prototype, 'getTaskRuns')
      .mockResolvedValue(
        createTaskRunsResponse([
          createRawTaskRun({ id: 'run-42', status: 'running' }),
        ]),
      )

    useTaskRunMonitorStore().follow('run-42')
    await vi.advanceTimersByTimeAsync(0)
    const initialCalls = getTaskRunsSpy.mock.calls.length

    await vi.advanceTimersByTimeAsync(10_000)
    expect(getTaskRunsSpy).toHaveBeenCalledTimes(initialCalls + 1)
  })

  it.each([
    [TaskStatus.CompletedFullySuccessful, 'success', 'completed'],
    [TaskStatus.Approved, 'success', 'completed'],
    [TaskStatus.Amalgamated, 'success', 'completed'],
    [TaskStatus.CompletePartlySuccessful, 'warning', 'partlyCompleted'],
    [TaskStatus.ApprovedPartlySuccessful, 'warning', 'partlyCompleted'],
    [TaskStatus.PartlyCompleted, 'warning', 'partlyCompleted'],
    [TaskStatus.Failed, 'error', 'failed'],
    [TaskStatus.Invalid, 'error', 'failed'],
    [TaskStatus.Terminated, 'error', 'terminated'],
  ])('ends the following of a run that is %s', async (status, type, key) => {
    vi.spyOn(PiWebserviceProvider.prototype, 'getTaskRuns').mockResolvedValue(
      createTaskRunsResponse([createRawTaskRun({ status })]),
    )
    vi.spyOn(
      PiWebserviceProvider.prototype,
      'getTaskRunStatus',
    ).mockResolvedValue(createStatus('C', 'run-1'))
    vi.useFakeTimers()
    const monitor = useTaskRunMonitorStore()
    monitor.followByTaskId('task', { name: 'Spill', timeZeroTimestamp: 0 })
    await vi.advanceTimersByTimeAsync(1100)

    expect(monitor.isFollowed('run-1')).toBe(false)
    const { alerts } = useAlertsStore()
    expect(alerts).toHaveLength(1)
    expect(alerts[0]).toMatchObject({
      type,
      message: `whatIfRuns.ended.${key}`,
    })
    expect(!!alerts[0].result).toBe(type !== 'error')
  })

  it.each([TaskStatus.Pending, TaskStatus.Running])(
    'keeps following a run that is %s',
    async (status) => {
      vi.spyOn(PiWebserviceProvider.prototype, 'getTaskRuns').mockResolvedValue(
        createTaskRunsResponse([createRawTaskRun({ status })]),
      )
      const monitor = useTaskRunMonitorStore()
      monitor.follow('run-1')
      await flushPromises()
      expect(monitor.isFollowed('run-1')).toBe(true)
      expect(useAlertsStore().alerts).toHaveLength(0)
    },
  )

  it('ends the following of a run that is missing for a minute', async () => {
    vi.useFakeTimers()
    const getTaskRuns = vi
      .spyOn(PiWebserviceProvider.prototype, 'getTaskRuns')
      .mockImplementation(async () => createTaskRunsResponse([]))
    const monitor = useTaskRunMonitorStore()
    monitor.follow('run-1')
    await vi.advanceTimersByTimeAsync(50_000)
    expect(monitor.isFollowed('run-1')).toBe(true)
    await vi.advanceTimersByTimeAsync(10_000)
    expect(monitor.isFollowed('run-1')).toBe(false)
    expect(useAlertsStore().alerts).toMatchObject([
      { type: 'warning', message: 'workflow.taskRunUnknownMessage' },
    ])

    // Followed again, it turns up and ends as usual
    let status = 'running'
    getTaskRuns.mockImplementation(async () =>
      createTaskRunsResponse([createRawTaskRun({ status })]),
    )
    monitor.follow('run-1')
    await vi.advanceTimersByTimeAsync(20_000)
    expect(monitor.isFollowed('run-1')).toBe(true)
    expect(monitor.unknownTaskRunIds).toEqual([])
    status = 'completed fully successful'
    await vi.advanceTimersByTimeAsync(10_000)
    expect(monitor.isFollowed('run-1')).toBe(false)
    expect(useAlertsStore().alerts).toHaveLength(2)
  })
})

function createStatus(code: string | null, taskRunId?: string) {
  return { version: '1', description: '', code, taskRunId } as never
}

describe('the task run of a task', () => {
  const minute = 60_000
  const spyOnStatus = () =>
    vi.spyOn(PiWebserviceProvider.prototype, 'getTaskRunStatus')

  beforeEach(() => {
    vi.useFakeTimers()
    vi.spyOn(PiWebserviceProvider.prototype, 'getTaskRuns').mockResolvedValue(
      createTaskRunsResponse([createRawTaskRun({ status: 'running' })]),
    )
  })

  it('is asked for until there is one, less and less often', async () => {
    const getStatus = spyOnStatus().mockResolvedValue(createStatus('P'))
    const monitor = useTaskRunMonitorStore()
    monitor.followByTaskId('task')

    await vi.advanceTimersByTimeAsync(minute)
    expect(getStatus).toHaveBeenCalledTimes(6)
    await vi.advanceTimersByTimeAsync(59 * minute)
    expect(getStatus.mock.calls.length).toBeLessThanOrEqual(66)

    getStatus.mockResolvedValue(createStatus('R', 'run-1'))
    await vi.advanceTimersByTimeAsync(minute)
    expect(monitor.isFollowed('run-1')).toBe(true)
    const count = getStatus.mock.calls.length
    await vi.advanceTimersByTimeAsync(5 * minute)
    expect(getStatus).toHaveBeenCalledTimes(count)
  })

  it('is asked for again after a failure, which is remembered', async () => {
    const getStatus = spyOnStatus().mockRejectedValue(new Error('offline'))
    const monitor = useTaskRunMonitorStore()
    monitor.followByTaskId('task')
    await vi.advanceTimersByTimeAsync(1000)
    const { failingSince } = monitor.lookups.task
    expect(failingSince).toBeDefined()
    await vi.advanceTimersByTimeAsync(minute)
    expect(monitor.lookups.task.failingSince).toBe(failingSince)

    getStatus.mockResolvedValue(createStatus('P'))
    await vi.advanceTimersByTimeAsync(minute)
    expect(monitor.lookups.task.failingSince).toBeUndefined()
  })

  it('is no longer asked for when the task does not exist', async () => {
    const cause = new Response('', { status: 404 })
    const getStatus = spyOnStatus().mockRejectedValue(
      new Error('Fetch Error', { cause }),
    )
    const monitor = useTaskRunMonitorStore()
    monitor.followByTaskId('task')
    await vi.advanceTimersByTimeAsync(50_000)
    expect(monitor.lookups.task.isUnknown).toBeUndefined()
    await vi.advanceTimersByTimeAsync(10 * minute)
    expect(getStatus).toHaveBeenCalledTimes(6)
    expect(monitor.lookups.task.isUnknown).toBe(true)
    expect(useAlertsStore().alerts).toHaveLength(1)
  })

  it('is not failed when the task is invalid at first', async () => {
    const getStatus = spyOnStatus().mockResolvedValue(createStatus('I'))
    const monitor = useTaskRunMonitorStore()
    monitor.followByTaskId('task', { name: 'Spill', timeZeroTimestamp: 0 })
    await vi.advanceTimersByTimeAsync(16_000)
    expect(monitor.lookups.task).toEqual({})
    getStatus.mockResolvedValue(createStatus('R', 'run-1'))
    await vi.advanceTimersByTimeAsync(15_000)
    expect(monitor.isFollowed('run-1')).toBe(true)
    expect(useAlertsStore().alerts).toHaveLength(0)
  })

  it('is not known when the task stays invalid', async () => {
    spyOnStatus().mockResolvedValue(createStatus('I'))
    const monitor = useTaskRunMonitorStore()
    monitor.followByTaskId('task', { name: 'Spill', timeZeroTimestamp: 0 })
    await vi.advanceTimersByTimeAsync(minute)
    expect(monitor.lookups.task).toEqual({ isUnknown: true })
    expect(useAlertsStore().alerts).toMatchObject([
      { type: 'warning', message: 'whatIfRuns.ended.unknown' },
    ])
  })

  it('is no longer asked for when the task ended without one', async () => {
    const getStatus = spyOnStatus().mockResolvedValue(createStatus('T'))
    const monitor = useTaskRunMonitorStore()
    monitor.followByTaskId('task', { name: 'Spill', timeZeroTimestamp: 0 })
    await vi.advanceTimersByTimeAsync(10 * minute)
    expect(getStatus).toHaveBeenCalledTimes(1)
    expect(useAlertsStore().alerts).toMatchObject([
      { type: 'error', message: 'whatIfRuns.ended.terminated' },
    ])
  })

  it('is asked for again after a reload', async () => {
    const getStatus = spyOnStatus().mockResolvedValue(createStatus('P'))
    useTaskRunMonitorStore().followByTaskId('task')
    await vi.advanceTimersByTimeAsync(1000)
    pinia?._e.stop()
    pinia = createPinia() as PiniaWithScope
    setActivePinia(pinia)
    getStatus.mockClear()

    useTaskRunMonitorStore()
    await vi.advanceTimersByTimeAsync(1000)
    expect(getStatus).toHaveBeenCalledTimes(1)
  })

  it('is no longer asked for after a sign-out', async () => {
    const unloaded: (() => void)[] = []
    authenticationManager.userManager = {
      getUser: () => Promise.resolve({ profile: { sub: 'alice' } }),
      events: {
        addUserLoaded: () => {},
        removeUserLoaded: () => {},
        addUserUnloaded: (callback: () => void) => unloaded.push(callback),
        removeUserUnloaded: () => {},
      },
    } as never
    const getStatus = spyOnStatus().mockResolvedValue(createStatus('P'))
    const monitor = useTaskRunMonitorStore()
    await vi.advanceTimersByTimeAsync(0)
    monitor.followByTaskId('task')
    monitor.follow('run-1')
    await vi.advanceTimersByTimeAsync(1000)
    expect(getStatus).toHaveBeenCalledTimes(1)

    unloaded.forEach((callback) => callback())
    const getRuns = vi.mocked(PiWebserviceProvider.prototype.getTaskRuns)
    getRuns.mockClear()
    await vi.advanceTimersByTimeAsync(10 * minute)
    expect(getStatus).toHaveBeenCalledTimes(1)
    expect(getRuns).not.toHaveBeenCalled()
    expect(monitor.isFollowed('run-1')).toBe(false)
    expect(sessionStorage).toHaveLength(0)
  })
})
