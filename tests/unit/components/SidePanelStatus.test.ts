// @vitest-environment jsdom
import { createPinia } from 'pinia'
import { afterEach, expect, test, vi } from 'vitest'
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
