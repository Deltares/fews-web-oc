// @vitest-environment jsdom
import { effectScope, nextTick, ref, type EffectScope } from 'vue'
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
import type { RelativePeriod } from '@/lib/period'
import { TaskStatus } from '@/lib/taskruns'
import { configManager } from '@/services/application-config'
import { systemTimeAuthority } from '@/services/system-time'
import { refreshTaskRuns, useTasksRuns } from './index'

const scopes: EffectScope[] = []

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
    description: 'Run 1',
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
  provideHostWebserviceContext({
    getBaseUrl: () => 'https://example.test/fewswebservices',
    getAuthorizationHeaders: async () => new Headers(),
  })
  provideHostRefreshContext({
    systemTick: ref(undefined),
  })
})

afterEach(() => {
  scopes.splice(0).forEach((scope) => scope.stop())
  provideHostWebserviceContext(null as unknown as HostWebserviceContext)
  provideHostRefreshContext(null as unknown as HostRefreshContext)
  vi.restoreAllMocks()
  vi.useRealTimers()
})

function createTasksRuns(
  options: Parameters<typeof useTasksRuns>[2] = {},
  dispatchPeriod = ref<RelativePeriod | null>(null),
) {
  const scope = effectScope()
  scopes.push(scope)
  return scope.run(() =>
    useTasksRuns(dispatchPeriod, ref(['wf-1']), {
      refreshIntervalSeconds: 0,
      ...options,
    }),
  )!
}

function spyOnTaskRuns() {
  return vi.spyOn(PiWebserviceProvider.prototype, 'getTaskRuns')
}

const runIds = (state: ReturnType<typeof useTasksRuns>) =>
  state.allTaskRuns.value.map((run) => run.taskRunId)

describe('useTasksRuns', () => {
  it('fetches, maps, filters task runs, and responds to refreshTaskRuns()', async () => {
    const firstBatch = [
      createRawTaskRun({ id: 'run-1', workflowId: 'wf-1', user: 'alice' }),
      createRawTaskRun({ id: 'run-2', workflowId: 'wf-2', user: 'bob' }),
    ]
    const secondBatch = [
      createRawTaskRun({ id: 'run-3', workflowId: 'wf-1', user: 'alice' }),
    ]
    const getTaskRunsSpy = vi
      .spyOn(PiWebserviceProvider.prototype, 'getTaskRuns')
      .mockResolvedValueOnce(createTaskRunsResponse(firstBatch))
      .mockResolvedValueOnce(createTaskRunsResponse(secondBatch))

    const scope = effectScope()
    scopes.push(scope)

    const state = scope.run(() =>
      useTasksRuns(
        ref({ startOffsetSeconds: -3600, endOffsetSeconds: 0 }),
        ref(['wf-1']),
        {
          refreshIntervalSeconds: 0,
          statuses: ref([TaskStatus.CompletedFullySuccessful]),
          userId: ref('alice'),
        },
      ),
    )!

    await flushPromises()

    expect(getTaskRunsSpy).toHaveBeenCalledTimes(1)
    expect(state.allTaskRuns.value).toHaveLength(2)
    expect(state.filteredTaskRuns.value.map((run) => run.taskRunId)).toEqual([
      'run-1',
    ])
    expect(state.outputStartTime.value).toEqual(
      new Date('2026-01-02T00:00:00Z'),
    )
    expect(state.outputEndTime.value).toEqual(new Date('2026-01-03T00:00:00Z'))
    expect(state.lastUpdatedTimestamp.value).toBeTypeOf('number')
    expect(state.error.value).toBeNull()

    refreshTaskRuns()
    await flushPromises()

    expect(getTaskRunsSpy).toHaveBeenCalledTimes(2)
    expect(state.filteredTaskRuns.value.map((run) => run.taskRunId)).toEqual([
      'run-3',
    ])
  })

  it('exposes fetch errors as Error | null', async () => {
    vi.spyOn(PiWebserviceProvider.prototype, 'getTaskRuns')
      .mockResolvedValueOnce(createTaskRunsResponse([]))
      .mockRejectedValueOnce(new Error('Task runs failed'))

    const scope = effectScope()
    scopes.push(scope)

    const state = scope.run(() =>
      useTasksRuns(ref(null), ref(['wf-1']), {
        refreshIntervalSeconds: 0,
      }),
    )!

    await flushPromises()
    await expect(state.fetch()).rejects.toThrow('Task runs failed')

    expect(state.error.value).toBeInstanceOf(Error)
    expect(state.error.value?.message).toBe('Task runs failed')
    expect(state.allTaskRuns.value).toEqual([])
  })

  it('passes topologyNodeId forecast parameters and recomputes startDispatchTime on refresh', async () => {
    let currentTime = new Date('2026-01-02T12:00:00Z')
    vi.spyOn(systemTimeAuthority, 'now').mockImplementation(() => currentTime)

    const getTaskRunsSpy = vi
      .spyOn(PiWebserviceProvider.prototype, 'getTaskRuns')
      .mockResolvedValue(createTaskRunsResponse([createRawTaskRun()]))

    const scope = effectScope()
    scopes.push(scope)

    scope.run(() =>
      useTasksRuns(
        ref({ startOffsetSeconds: -3600, endOffsetSeconds: 0 }),
        ref(['wf-1']),
        {
          topologyNodeId: ref('node-42'),
          refreshIntervalSeconds: 0,
        },
      ),
    )!

    await flushPromises()

    expect(getTaskRunsSpy).toHaveBeenCalledTimes(1)
    expect(getTaskRunsSpy).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        topologyNodeId: 'node-42',
        forecastCount: 99999,
        startForecastTime: '1900-01-01T00:00:00Z',
        endForecastTime: '3000-12-31T23:59:59Z',
        startDispatchTime: '2026-01-02T11:00:00Z',
      }),
    )

    currentTime = new Date('2026-01-02T12:05:00Z')
    refreshTaskRuns()
    await flushPromises()

    expect(getTaskRunsSpy).toHaveBeenCalledTimes(2)
    expect(getTaskRunsSpy).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        topologyNodeId: 'node-42',
        startDispatchTime: '2026-01-02T11:05:00Z',
      }),
    )
  })

  it('moves a relative dispatch period along on system tick refreshes', async () => {
    let currentTime = new Date('2026-01-02T12:00:00Z')
    vi.spyOn(systemTimeAuthority, 'now').mockImplementation(() => currentTime)
    const systemTick = ref<Date>()
    provideHostRefreshContext({ systemTick })
    const getTaskRunsSpy = vi
      .spyOn(PiWebserviceProvider.prototype, 'getTaskRuns')
      .mockResolvedValue(createTaskRunsResponse([createRawTaskRun()]))

    const scope = effectScope()
    scopes.push(scope)
    scope.run(() =>
      useTasksRuns(
        ref({ startOffsetSeconds: -3600, endOffsetSeconds: 0 }),
        ref(['wf-1']),
        { refreshIntervalSeconds: 0 },
      ),
    )
    await flushPromises()

    currentTime = new Date('2026-01-02T12:05:00Z')
    systemTick.value = currentTime
    await flushPromises()

    expect(getTaskRunsSpy).toHaveBeenCalledTimes(2)
    expect(getTaskRunsSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({ startDispatchTime: '2026-01-02T11:05:00Z' }),
    )
  })

  it('polls on the refresh interval', async () => {
    vi.useFakeTimers()
    const spy = spyOnTaskRuns().mockResolvedValue(createTaskRunsResponse([]))

    createTasksRuns({ refreshIntervalSeconds: 10 })
    await vi.advanceTimersByTimeAsync(0)
    expect(spy).toHaveBeenCalledTimes(1)

    await vi.advanceTimersByTimeAsync(10_000)
    expect(spy).toHaveBeenCalledTimes(2)
  })

  it('does not join a pending request on an explicit refresh', async () => {
    const resolvers: ((response: TaskRunsResponse) => void)[] = []
    const spy = spyOnTaskRuns().mockImplementation(
      () => new Promise((resolve) => resolvers.push(resolve)),
    )
    const state = createTasksRuns()
    await flushPromises()

    refreshTaskRuns()
    await flushPromises()
    expect(spy).toHaveBeenCalledTimes(2)

    void state.fetch()
    await flushPromises()
    expect(spy).toHaveBeenCalledTimes(3)

    resolvers[2](createTaskRunsResponse([createRawTaskRun({ id: 'new' })]))
    resolvers[0](createTaskRunsResponse([createRawTaskRun({ id: 'old' })]))
    await flushPromises()
    expect(runIds(state)).toEqual(['new'])
  })

  it('skips task runs with an unknown status', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    spyOnTaskRuns().mockResolvedValue(
      createTaskRunsResponse([
        createRawTaskRun({ id: 'run-bad', status: 'unheard of' }),
        createRawTaskRun({ id: 'run-good' }),
      ]),
    )

    const state = createTasksRuns()
    await flushPromises()

    expect(runIds(state)).toEqual(['run-good'])
    expect(state.error.value).toBeNull()
  })

  it('keeps the last task runs when a refresh fails', async () => {
    spyOnTaskRuns()
      .mockResolvedValueOnce(createTaskRunsResponse([createRawTaskRun()]))
      .mockRejectedValueOnce(new Error('Task runs failed'))
    const state = createTasksRuns()
    await flushPromises()

    await expect(state.fetch()).rejects.toThrow('Task runs failed')
    await flushPromises()

    expect(runIds(state)).toEqual(['run-1'])
  })

  it('ignores a what-if conversion that finishes after a newer one', async () => {
    vi.spyOn(configManager, 'get').mockReturnValue('https://example.test/ws')
    let resolveScenario!: () => void
    vi.spyOn(
      PiWebserviceProvider.prototype,
      'getWhatIfScenarios',
    ).mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveScenario = () => resolve({ whatIfScenarioDescriptors: [] })
        }),
    )
    spyOnTaskRuns()
      .mockResolvedValueOnce(
        createTaskRunsResponse([
          {
            ...createRawTaskRun({ id: 'old' }),
            whatIfScenarioId: 'scenario-1',
          } as FewsPiTaskRun,
        ]),
      )
      .mockResolvedValueOnce(
        createTaskRunsResponse([createRawTaskRun({ id: 'new' })]),
      )
    const state = createTasksRuns()
    await flushPromises()

    refreshTaskRuns()
    await flushPromises()
    resolveScenario()
    await flushPromises()

    expect(runIds(state)).toEqual(['new'])
  })

  it('fetches again when the period, topology node or statuses change', async () => {
    const spy = spyOnTaskRuns().mockResolvedValue(createTaskRunsResponse([]))
    const dispatchPeriod = ref<RelativePeriod | null>(null)
    const topologyNodeId = ref<string>()
    const taskRunStatusIds = ref([TaskStatus.Running])

    createTasksRuns({ topologyNodeId, taskRunStatusIds }, dispatchPeriod)
    await flushPromises()

    dispatchPeriod.value = { startOffsetSeconds: -60, endOffsetSeconds: 0 }
    await flushPromises()
    topologyNodeId.value = 'node-1'
    await flushPromises()
    taskRunStatusIds.value = [TaskStatus.Pending]
    await flushPromises()

    expect(spy).toHaveBeenCalledTimes(4)
  })

  // Vitest fails the run on an unhandled rejection.
  it('handles a failing global refresh', async () => {
    spyOnTaskRuns()
      .mockResolvedValueOnce(createTaskRunsResponse([]))
      .mockRejectedValueOnce(new Error('Task runs failed'))
    const state = createTasksRuns()
    await flushPromises()

    refreshTaskRuns()

    await vi.waitFor(() =>
      expect(state.error.value?.message).toBe('Task runs failed'),
    )
  })
})

describe('useTasksRuns when a request fails', () => {
  const settle = () => new Promise((resolve) => setTimeout(resolve))

  async function loadThenFail(node = ref('node')) {
    const getTaskRuns = vi
      .spyOn(PiWebserviceProvider.prototype, 'getTaskRuns')
      .mockResolvedValue(createTaskRunsResponse([createRawTaskRun()]))
    const tasks = createTasksRuns({ topologyNodeId: node })
    await vi.waitFor(() => expect(tasks.allTaskRuns.value).toHaveLength(1))
    getTaskRuns.mockRejectedValue(new Error('offline'))
    return { tasks, getTaskRuns, node }
  }

  it('says so and keeps the list until an answer comes again', async () => {
    const { tasks, getTaskRuns } = await loadThenFail()
    await expect(tasks.fetch()).rejects.toThrow('offline')
    await vi.waitFor(() => expect(tasks.hasFailed.value).toBe(true))
    expect(tasks.allTaskRuns.value).toHaveLength(1)
    expect(tasks.lastUpdatedTimestamp.value).not.toBeNull()

    getTaskRuns.mockResolvedValue(createTaskRunsResponse([]))
    await tasks.fetch()
    await vi.waitFor(() => expect(tasks.hasFailed.value).toBe(false))
    expect(tasks.allTaskRuns.value).toEqual([])
  })

  it('does not let a slow answer for another node fill the list', async () => {
    // The what-if scenarios are asked beside the task runs
    vi.spyOn(configManager, 'get').mockReturnValue('https://example.test/rest')
    let answerScenario!: () => void
    vi.spyOn(
      PiWebserviceProvider.prototype,
      'getWhatIfScenarios',
    ).mockImplementation(
      () =>
        new Promise((resolve) => {
          answerScenario = () =>
            resolve({ whatIfScenarioDescriptors: [] } as never)
        }),
    )
    const getTaskRuns = vi
      .spyOn(PiWebserviceProvider.prototype, 'getTaskRuns')
      .mockResolvedValue(
        createTaskRunsResponse([
          createRawTaskRun({ whatIfScenarioId: 'scenario' } as never),
        ]),
      )
    const node = ref('node')
    const tasks = createTasksRuns({ topologyNodeId: node })
    await vi.waitFor(() => expect(answerScenario).toBeDefined())

    getTaskRuns.mockRejectedValue(new Error('offline'))
    node.value = 'other'
    await vi.waitFor(() => expect(tasks.hasFailed.value).toBe(true))
    answerScenario()
    await settle()

    expect(tasks.allTaskRuns.value).toEqual([])
    expect(tasks.isLoading.value).toBe(false)
  })

  it('does not keep the list of another node', async () => {
    const { tasks, node } = await loadThenFail()
    node.value = 'other'
    await settle()
    await vi.waitFor(() => expect(tasks.hasFailed.value).toBe(true))
    expect(tasks.allTaskRuns.value).toEqual([])
    expect(tasks.lastUpdatedTimestamp.value).toBeNull()
  })
})
