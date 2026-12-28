// @vitest-environment jsdom
import { createPinia } from 'pinia'
import { afterEach, expect, test, vi } from 'vite-plus/test'
import { createApp, defineComponent, h, nextTick, type App } from 'vue'
import { createI18n } from 'vue-i18n'

import SidePanelStatusMarks from '@/components/sidepanel/SidePanelStatusMarks.vue'
import en from '@/locales/en.json'
import type { SidePanelType } from '@/lib/sidepanel'
import { useSidePanelStatus } from '@/services/useSidePanelStatus'
import { useConfigStore } from '@/stores/config'
import { useImportExportStatusStore } from '@/stores/importExportStatus'

const provider = vi.hoisted(() => ({
  getImportStatus: vi.fn(),
  getExportStatus: vi.fn(),
  getTaskRuns: vi.fn(),
}))
vi.mock('@deltares/fews-pi-requests', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  PiWebserviceProvider: class {
    getImportStatus = provider.getImportStatus
    getExportStatus = provider.getExportStatus
    getTaskRuns = provider.getTaskRuns
  },
}))
vi.mock('@/services/application-config', () => ({
  configManager: { get: () => 'https://example.com' },
}))

const workflows = vi.hoisted(() => ({ fetch: vi.fn() }))
vi.mock('@/lib/workflows', () => ({
  fetchWorkflowsWithExpectedRunTime: workflows.fetch,
}))

let app: App
afterEach(() => {
  app.unmount()
  localStorage.clear()
  vi.resetAllMocks()
})

const failing = (dataFeed: string) => ({
  mcId: 'mc',
  dataFeed,
  directory: dataFeed,
  filesFailedCount: 3,
})

function mount(panels: SidePanelType[], enabled: Record<string, boolean>) {
  if (!workflows.fetch.getMockImplementation()) {
    workflows.fetch.mockResolvedValue([])
  }
  const pinia = createPinia()
  let statusOf!: ReturnType<typeof useSidePanelStatus>
  app = createApp(
    defineComponent({
      setup() {
        useConfigStore().general.sidePanel = Object.fromEntries(
          Object.entries(enabled).map(([key, value]) => [
            key,
            { enabled: value },
          ]),
        )
        statusOf = useSidePanelStatus(panels)
        return () =>
          h(
            'div',
            panels.map((type) =>
              h(SidePanelStatusMarks, { status: statusOf(type) }),
            ),
          )
      },
    }),
  )
  app.use(pinia)
  app.use(createI18n({ legacy: false, locale: 'en', messages: { en } }))
  const element = document.createElement('div')
  app.mount(element)
  return { statusOf, element, store: useImportExportStatusStore(pinia) }
}

const flush = async () => {
  await new Promise((resolve) => setTimeout(resolve))
  await nextTick()
}

test('counts failing imports and exports on one button', async () => {
  provider.getImportStatus.mockResolvedValue({
    importStatus: [failing('a')],
  })
  provider.getExportStatus.mockResolvedValue({
    exportStatus: [failing('b'), failing('c')],
  })
  const { statusOf, element, store } = mount(['importStatus'], {
    importStatus: true,
    exportStatus: true,
  })
  await flush()

  expect(statusOf('importStatus')).toEqual({
    count: 3,
    quiet: false,
    unavailable: false,
    description: '1 import and 2 exports with failed files',
  })
  const badge = element.querySelector('[data-name="ui-count-badge"]')!
  expect(badge.getAttribute('data-count')).toBe('3')
  expect(badge.hasAttribute('data-quiet')).toBe(false)

  store.markSeen(store.failedKeys(['import', 'export']))
  await nextTick()
  expect(badge.getAttribute('data-count')).toBe('3')
  expect(badge.hasAttribute('data-quiet')).toBe(true)
})

test('shows that the status is not available', async () => {
  provider.getImportStatus.mockRejectedValue(new Error('offline'))
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  const { statusOf, element } = mount(['importStatus'], { importStatus: true })
  await flush()

  expect(statusOf('importStatus')?.description).toMatch(
    /^Import status not available since \d\d:\d\d$/,
  )
  expect(
    element.querySelector('[data-testid="status-unavailable"]'),
  ).not.toBeNull()
  expect(provider.getExportStatus).not.toHaveBeenCalled()
})

test('requests nothing for panels that are not there', async () => {
  const { statusOf } = mount(['share'], { importStatus: true })
  await flush()

  expect(statusOf('share')).toBeUndefined()
  expect(provider.getImportStatus).not.toHaveBeenCalled()
  expect(provider.getTaskRuns).not.toHaveBeenCalled()
})

test('does not mark a button for what is not offered', async () => {
  provider.getImportStatus.mockRejectedValue(
    new Error('Fetch Error', { cause: new Response(null, { status: 404 }) }),
  )
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  const { statusOf } = mount(['importStatus'], { importStatus: true })
  await flush()

  expect(statusOf('importStatus')).toMatchObject({
    unavailable: false,
    description: undefined,
  })
})

test('says that tasks cannot be counted without the workflows', async () => {
  provider.getTaskRuns.mockResolvedValue({ taskRuns: [] })
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.spyOn(console, 'error').mockImplementation(() => {})
  let fail!: (error: Error) => void
  workflows.fetch.mockReturnValue(
    new Promise((_, reject) => {
      fail = reject
    }),
  )
  const { statusOf } = mount(['taskOverview'], {})
  await flush()
  // Still loading
  expect(statusOf('taskOverview')?.unavailable).toBe(false)

  fail(new Error('offline'))
  await flush()
  expect(statusOf('taskOverview')?.description).toMatch(
    /^Task status not available since/,
  )
})
