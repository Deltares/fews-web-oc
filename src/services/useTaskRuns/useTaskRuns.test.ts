import { effectScope, nextTick, ref, type EffectScope } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import {
  PiWebserviceProvider,
  type TaskRun as FewsPiTaskRun,
  type TaskRunsFilter,
  type TaskRunsResponse,
} from '@deltares/fews-pi-requests'
import {
  provideHostRefreshContext,
  provideHostWebserviceContext,
  type HostRefreshContext,
  type HostWebserviceContext,
} from '@deltares/fews-web-oc-composables'
import { TaskStatus } from '@/lib/taskruns'
import { useTaskRuns } from './index'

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
})

describe('useTaskRuns', () => {
  it('skips requests when filter is undefined', async () => {
    const getTaskRunsSpy = vi.spyOn(
      PiWebserviceProvider.prototype,
      'getTaskRuns',
    )

    const scope = effectScope()
    scopes.push(scope)

    const state = scope.run(() =>
      useTaskRuns({
        filter: () => undefined,
        refresh: { policies: ['manual'] },
      }),
    )!

    await flushPromises()

    expect(getTaskRunsSpy).not.toHaveBeenCalled()
    expect(state.taskRuns.value).toEqual([])
    expect(state.error.value).toBeNull()
  })

  it('maps raw PI TaskRun records to WebOC TaskRun objects', async () => {
    const raw = createRawTaskRun()
    const getTaskRunsSpy = vi
      .spyOn(PiWebserviceProvider.prototype, 'getTaskRuns')
      .mockResolvedValue(createTaskRunsResponse([raw]))

    const filter = ref<TaskRunsFilter | undefined>(undefined)
    const scope = effectScope()
    scopes.push(scope)

    const state = scope.run(() =>
      useTaskRuns({
        filter,
        refresh: { policies: ['manual'] },
      }),
    )!

    expect(getTaskRunsSpy).not.toHaveBeenCalled()

    filter.value = { taskRunIds: ['run-1'] }
    await flushPromises()

    expect(getTaskRunsSpy).toHaveBeenCalledTimes(1)
    expect(state.error.value).toBeNull()
    expect(state.hasLoaded.value).toBe(true)
    expect(state.taskRuns.value).toEqual([
      {
        taskRunId: 'run-1',
        workflowId: 'wf-1',
        userId: 'alice',
        fssId: 'fss-1',
        status: TaskStatus.CompletedFullySuccessful,
        description: 'Forecast run',
        timeZeroTimestamp: new Date('2026-01-02T03:00:00Z').getTime(),
        dispatchTimestamp: new Date('2026-01-02T03:05:00Z').getTime(),
        completionTimestamp: new Date('2026-01-02T03:10:00Z').getTime(),
        isCurrent: true,
        outputStartTimestamp: new Date('2026-01-02T00:00:00Z').getTime(),
        outputEndTimestamp: new Date('2026-01-03T00:00:00Z').getTime(),
        whatIfScenario: null,
      },
    ])
  })

  it('skips task runs with an unknown status without throwing', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.spyOn(PiWebserviceProvider.prototype, 'getTaskRuns').mockResolvedValue(
      createTaskRunsResponse([
        createRawTaskRun({ id: 'run-bad', status: 'unheard of' }),
        createRawTaskRun({ id: 'run-good' }),
      ]),
    )

    const scope = effectScope()
    scopes.push(scope)

    const state = scope.run(() =>
      useTaskRuns({
        filter: { taskRunIds: ['run-bad', 'run-good'] },
        refresh: { policies: ['manual'], immediate: false },
      }),
    )!

    await state.fetch()

    expect(state.taskRuns.value.map((run) => run.taskRunId)).toEqual([
      'run-good',
    ])
    expect(warnSpy).toHaveBeenCalledTimes(1)
  })

  it('exposes request failures as Error | null', async () => {
    const failure = new Error('PI service unavailable')
    vi.spyOn(PiWebserviceProvider.prototype, 'getTaskRuns').mockRejectedValue(
      failure,
    )

    const scope = effectScope()
    scopes.push(scope)

    const state = scope.run(() =>
      useTaskRuns({
        filter: { taskRunIds: ['run-1'] },
        refresh: { policies: ['manual'], immediate: false },
      }),
    )!

    await expect(state.fetch()).rejects.toThrow('PI service unavailable')

    expect(state.error.value).toBeInstanceOf(Error)
    expect(state.error.value?.message).toBe('PI service unavailable')
    expect(state.taskRuns.value).toEqual([])
  })
})
