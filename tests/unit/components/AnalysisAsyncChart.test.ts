// @vitest-environment jsdom
import { createApp, h, ref, type App } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import {
  PiWebserviceProvider,
  type TaskRunStatusResponse,
} from '@deltares/fews-pi-requests'
import {
  provideHostRefreshContext,
  provideHostWebserviceContext,
  resetHostRefreshContext,
  resetHostWebserviceContext,
} from '@deltares/fews-web-oc-composables'
import AnalysisAsyncChart from '@/components/analysis/AnalysisAsyncChart.vue'
import type { AsyncChart } from '@/lib/analysis'

vi.mock('@/components/analysis/AnalysisChartCard.vue', () => ({
  default: { render: () => null },
}))
vi.mock('@/components/tasks/TaskRunSummary.vue', () => ({
  default: { render: () => null },
}))
vi.mock('@/components/ui/skeleton/UiSkeleton.vue', () => ({
  default: { render: () => null },
}))
vi.mock('@/lib/analysis', () => ({ createNewChartsForFilters: vi.fn() }))
vi.mock('@/services/useProducts', () => ({}))

let app: App

beforeEach(() => {
  vi.useFakeTimers()
  provideHostWebserviceContext({
    getBaseUrl: () => 'https://example.test/fewswebservices',
    getAuthorizationHeaders: async () => new Headers(),
  })
  provideHostRefreshContext({ systemTick: ref(undefined) })
})

afterEach(() => {
  app.unmount()
  resetHostWebserviceContext()
  resetHostRefreshContext()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

function mount(status: TaskRunStatusResponse) {
  const statusSpy = vi
    .spyOn(PiWebserviceProvider.prototype, 'getTaskRunStatus')
    .mockResolvedValue(status)
  const runsSpy = vi
    .spyOn(PiWebserviceProvider.prototype, 'getTaskRuns')
    .mockReturnValue(new Promise(() => {}))
  const chart = { taskId: 'task-1', results: {} } as AsyncChart
  app = createApp({ render: () => h(AnalysisAsyncChart, { chart }) })
  app.mount(document.createElement('div'))
  return { statusSpy, runsSpy }
}

describe('AnalysisAsyncChart', () => {
  it('polls the status without fetching task runs until there is a run', async () => {
    const { statusSpy, runsSpy } = mount({} as TaskRunStatusResponse)

    await vi.advanceTimersByTimeAsync(3000)

    expect(statusSpy.mock.calls.length).toBeGreaterThan(2)
    expect(runsSpy).not.toHaveBeenCalled()
  })

  it('stops polling the status once the task run ID is known', async () => {
    const { statusSpy, runsSpy } = mount({
      taskRunId: 'run-1',
    } as TaskRunStatusResponse)

    await vi.advanceTimersByTimeAsync(3000)

    expect(statusSpy).toHaveBeenCalledTimes(1)
    expect(runsSpy).toHaveBeenCalledTimes(1)
  })
})
