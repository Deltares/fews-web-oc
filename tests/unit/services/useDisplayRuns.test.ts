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

  const app = createApp({
    setup() {
      useDisplayRuns(config, {})
      return () => null
    },
  })
  app.use(pinia).use(i18n).mount(document.createElement('div'))

  await vi.waitFor(() =>
    expect(picks.getTaskRunById('run-a')?.isCurrent).toBe(false),
  )
  app.unmount()
})
