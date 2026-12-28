// @vitest-environment jsdom
import { createApp, h, ref } from 'vue'
import { createI18n } from 'vue-i18n'
import en from '@/locales/en.json'
import { afterEach, describe, expect, test, vi } from 'vite-plus/test'
import { PiWebserviceProvider } from '@deltares/fews-pi-requests'
import {
  provideHostRefreshContext,
  provideHostWebserviceContext,
} from '@deltares/fews-web-oc-composables'
import type { WorkflowItem } from '@/lib/workflows'
import WhatIfDisplay from './WhatIfDisplay.vue'

const stub = vi.hoisted(() => () => ({ default: { render: () => null } }))
vi.mock('./WhatIfScenarioSelect.vue', stub)
vi.mock('./ExpectedWorkflowRuntime.vue', stub)
vi.mock('./AvailableWorkflowServers.vue', stub)
vi.mock('@jsonforms/vue', () => ({ JsonForms: { render: () => null } }))
vi.mock('@/components/ui/jsonforms', () => ({
  createJsonFormsAjv: () => ({}),
  uiJsonFormsConfig: {},
  uiRenderers: [],
}))
vi.mock('@/lib/whatif', () => ({
  getErrorsForProperties: () => [],
  getJsonDataFromProperties: () => ({}),
}))
vi.mock('@/lib/whatif/fetch', () => ({}))
vi.mock('@/services/useTasksRuns', () => ({}))
vi.mock('@/services/useWhatIfTemplateSchemas', async () => {
  const { ref } = await import('vue')
  return {
    useWhatIfTemplateSchemas: () => ({
      jsonSchema: ref({}),
      uiSchema: ref(),
    }),
  }
})
vi.mock('@/services/useWorkflowBoundingBox', () => ({
  useWorkflowBoundingBox: () => ({}),
}))
vi.mock('@/stores/availableWhatIfTemplates', () => ({
  useAvailableWhatIfTemplatesStore: () => ({
    byId: (id: string) => ({ id, name: id }),
  }),
}))
vi.mock('@/stores/alerts', () => ({ useAlertsStore: () => ({}) }))
vi.mock('@/stores/workflows', () => ({
  useWorkflowsStore: () => ({}),
  WorkflowType: {},
}))
vi.mock('./WhatIfRuns.vue', stub)
vi.mock('@/stores/whatIfRuns', () => ({
  useWhatIfRunsStore: () => ({ isSent: () => false, isSending: () => false }),
}))

let cleanup: (() => void) | undefined

function mount() {
  provideHostWebserviceContext({
    getBaseUrl: () => 'https://example.test/FewsWebServices',
    getAuthorizationHeaders: async () => new Headers(),
  })
  provideHostRefreshContext({ systemTick: ref<Date>() })
  const workflow = (id: string) =>
    ({ id, whatIfTemplateId: id }) as WorkflowItem
  const workflows = ref([workflow('wf-1')])
  const container = document.createElement('div')
  document.body.appendChild(container)
  // The time zero is required even when its field is hidden.
  const app = createApp(() =>
    h(WhatIfDisplay, {
      workflows: workflows.value,
      hideTimeZeroSelect: true,
    }),
  )
  app.use(createI18n({ legacy: false, locale: 'en', messages: { en } }))
  app.mount(container)
  cleanup = () => {
    app.unmount()
    container.remove()
  }
  const submit = () =>
    [...container.querySelectorAll('button')].find(
      (button) => button.textContent?.trim() === 'Submit',
    )!
  return {
    canSubmit: () =>
      !submit().disabled && submit().getAttribute('aria-disabled') !== 'true',
    switchWorkflow: (id: string) => (workflows.value = [workflow(id)]),
  }
}

afterEach(() => {
  cleanup?.()
  provideHostWebserviceContext(undefined as never)
  provideHostRefreshContext(undefined as never)
  vi.restoreAllMocks()
})

describe('WhatIfDisplay submit', () => {
  test('is blocked when the time zero is emptied by a failed request', async () => {
    vi.spyOn(PiWebserviceProvider.prototype, 'getForecastTimes')
      .mockResolvedValueOnce({
        selectedTimeZero: '2026-01-01T00:00:00Z',
        previousTimeZeros: [],
        nextTimeZeros: [],
        valid: true,
      })
      .mockRejectedValue(new Error('Network error'))
    const { canSubmit, switchWorkflow } = mount()

    await vi.waitFor(() => expect(canSubmit()).toBe(true))
    switchWorkflow('wf-2')
    await vi.waitFor(() => expect(canSubmit()).toBe(false))
  })
})
