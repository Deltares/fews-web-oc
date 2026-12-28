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
})
