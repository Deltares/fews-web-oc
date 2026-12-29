// @vitest-environment jsdom
import { createPinia, setActivePinia } from 'pinia'
import { expect, test, vi } from 'vite-plus/test'
import { createApp } from 'vue'

import type { TaskRun } from '@/lib/taskruns'
import { i18n, loadLocale } from '@/plugins/i18n'
import { useSidePanelStatus } from '@/services/useSidePanelStatus'
import { useTaskRunsStore } from '@/stores/taskRuns'

vi.mock('@/services/application-config', () => ({
  configManager: { get: () => 'https://example.test/rest' },
}))
// These ask the web service when they are made
vi.mock('@/stores/config', () => ({
  useConfigStore: () => ({ general: {} }),
}))
vi.mock('@/stores/failedTasks', () => ({
  useFailedTasksStore: () => ({}),
}))
vi.mock('@/stores/importExportStatus', () => ({
  useImportExportStatusStore: () => ({}),
}))

test('counts the picked runs on the button of their panel', async () => {
  await loadLocale('en-GB')
  const pinia = createPinia()
  setActivePinia(pinia)
  let statusOf!: ReturnType<typeof useSidePanelStatus>
  const app = createApp({
    setup() {
      statusOf = useSidePanelStatus(['nonCurrentData'])
      return () => null
    },
  })
  app.use(pinia).use(i18n).mount(document.createElement('div'))

  expect(statusOf('nonCurrentData')).toMatchObject({ count: 0 })
  useTaskRunsStore().toggleTaskRun({ taskRunId: 'a' } as TaskRun)
  useTaskRunsStore().toggleTaskRun({ taskRunId: 'b' } as TaskRun)
  expect(statusOf('nonCurrentData')).toMatchObject({
    count: 2,
    color: 'primary',
    description: '2 picked runs',
  })
  app.unmount()
})
