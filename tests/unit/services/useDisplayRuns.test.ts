// @vitest-environment jsdom
import {
  provideHostRefreshContext,
  provideHostWebserviceContext,
} from '@deltares/fews-web-oc-composables'
import { PiWebserviceProvider } from '@deltares/fews-pi-requests'
import { createPinia, setActivePinia } from 'pinia'
import { expect, test, vi } from 'vite-plus/test'
import { createApp, ref } from 'vue'

import type { DisplayConfig } from '@/lib/display/DisplayConfig'
import type { TaskRun } from '@/lib/taskruns'
import { i18n } from '@/plugins/i18n'
import { useDisplayRuns } from '@/services/useDisplayRuns'
import { useShownRunsStore } from '@/stores/shownRuns'
import { useTaskRunsStore } from '@/stores/taskRuns'

vi.mock('@/services/application-config', () => ({
  configManager: { get: () => 'https://example.test/rest' },
}))
// These ask the web service when they are made
vi.mock('@/stores/availableWorkflows', () => ({
  useAvailableWorkflowsStore: () => ({ byId: () => undefined }),
}))
vi.mock('@/stores/systemTime', () => ({
  useSystemTimeStore: () => ({ systemTime: new Date() }),
}))

test('renews the picks with the task runs of the display', async () => {
  provideHostWebserviceContext({
    getBaseUrl: () => 'https://example.test/rest',
    getAuthorizationHeaders: async () => new Headers(),
  })
  provideHostRefreshContext({ systemTick: ref(undefined) })
  vi.spyOn(PiWebserviceProvider.prototype, 'getTaskRuns').mockResolvedValue({
    taskRuns: [
      {
        id: 'run-a',
        workflowId: 'coastal',
        status: 'approved',
        current: false,
        time0: '2026-01-01T00:00:00Z',
      },
    ],
  } as never)
  const config = {
    subplots: [
      {
        series: [{ name: 'Level', taskRunId: 'run-a', dataResources: ['a'] }],
      },
    ],
    requests: [],
  } as unknown as DisplayConfig

  const pinia = createPinia()
  setActivePinia(pinia)
  const picks = useTaskRunsStore()
  picks.toggleTaskRun({ taskRunId: 'run-a', isCurrent: true } as TaskRun)

  // From an address, and not in FEWS
  picks.unknownPicks = [{ taskRunId: 'run-b', state: 'gone' }]

  const app = createApp({
    setup() {
      const { missingPicks } = useDisplayRuns(config, {})
      expect(missingPicks.value).toEqual([
        { taskRunId: 'run-b', reason: 'gone' },
      ])
      return () => null
    },
  })
  app.use(pinia).use(i18n).mount(document.createElement('div'))

  await vi.waitFor(() =>
    expect(picks.getTaskRunById('run-a')?.isCurrent).toBe(false),
  )
  app.unmount()
})

test('gives the runs of a chart their numbers while it is there', async () => {
  vi.spyOn(PiWebserviceProvider.prototype, 'getTaskRuns').mockResolvedValue({
    taskRuns: [],
  } as never)
  const series = (index: number, taskRunId: string) => ({
    name: `Level [${index}]`,
    taskRunId,
    dataResources: [taskRunId],
  })
  const config = {
    subplots: [{ series: [series(1, 'run-a'), series(2, 'run-b')] }],
    forecastLegend: 'Model: [1] today\nModel: [2] yesterday',
    requests: [],
  } as unknown as DisplayConfig
  const resources = Object.fromEntries(
    ['run-a', 'run-b'].map((id, day) => [
      id,
      {
        header: { forecastDate: new Date(Date.UTC(2026, 0, day + 1)) },
        data: [],
      },
    ]),
  ) as never

  const pinia = createPinia()
  setActivePinia(pinia)
  const app = createApp({
    setup() {
      useDisplayRuns(config, resources)
      return () => null
    },
  })
  app.use(pinia).use(i18n).mount(document.createElement('div'))
  const numbers = useShownRunsStore()

  await vi.waitFor(() => expect(numbers.getNumber('run-b')).toBe(2))
  expect(numbers.getNumber('run-a')).toBe(1)
  app.unmount()
  expect(numbers.getNumber('run-b')).toBeUndefined()
})
