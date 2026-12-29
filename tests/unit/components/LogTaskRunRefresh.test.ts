// @vitest-environment jsdom
import { createApp, h, nextTick, ref, shallowRef, type Component } from 'vue'
import { describe, expect, it, vi } from 'vite-plus/test'
import { PiWebserviceProvider } from '@deltares/fews-pi-requests'
import { createI18n } from 'vue-i18n'
import en from '@/locales/en.json'
import {
  provideHostRefreshContext,
  provideHostWebserviceContext,
  resetHostRefreshContext,
  resetHostWebserviceContext,
} from '@deltares/fews-web-oc-composables'
import LogDisplayComponent from '@/components/logdisplay/LogDisplayComponent.vue'
import LogSidePanelComponent from '@/components/logdisplay/LogSidePanelComponent.vue'
import type { LogMessage } from '@/lib/log'

const { stub, logs } = vi.hoisted(() => ({
  stub: () => ({ default: { render: () => null } }),
  logs: {} as { isLoading: { value: boolean } },
}))

vi.mock('@/components/logdisplay/LogItem.vue', stub)
vi.mock('@/components/logdisplay/DateSeparator.vue', stub)
vi.mock('@/components/logdisplay/NewLogMessage.vue', stub)
vi.mock('@/components/logdisplay/LogLevelFilter.vue', stub)
vi.mock('@/components/logdisplay/LogTypeFilter.vue', stub)
vi.mock('@/components/tasks/PeriodFilterControl.vue', stub)
vi.mock('@/components/sidepanel/PanelRefreshFooter.vue', stub)
vi.mock('@/components/ui/virtual/UiVirtualList.vue', stub)
vi.mock('@/components/ui/scroll-marks', () => ({
  UiScrollMarks: stub().default,
}))
vi.mock('@/components/ui/toolbar/UiToolbar.vue', stub)
vi.mock('@/components/ui/field/UiTextField.vue', stub)
vi.mock('@/components/ui/field/UiNumberField.vue', stub)
vi.mock('@/components/ui/layout/UiSpacer.vue', stub)
vi.mock('@/components/ui/select/UiSelect.vue', stub)
vi.mock('@/components/ui/button/UiIconButton.vue', stub)
vi.mock('@/components/ui/button/UiButton.vue', stub)
vi.mock('@/components/ui/date-time/UiDatePicker.vue', stub)
vi.mock('@/components/ui/card/UiSheet.vue', stub)
vi.mock('@/components/ui/icon/UiIcon.vue', stub)
vi.mock('@/components/ui/drawer', () => ({
  UiNavigationDrawer: stub().default,
}))

vi.mock('@/services/useLogDisplayLogs', () => ({
  useLogDisplayLogs: () => {
    const isLoading = ref(false)
    logs.isLoading = isLoading
    return {
      logMessages: shallowRef([{ taskRunId: 'run-1' } as LogMessage]),
      groupedByTaskRunId: ref([]),
      lastUpdatedTimestamp: ref(null),
      isLoading,
    }
  },
}))
vi.mock('@/components/logdisplay/useDaySections', () => ({
  useDaySections: () => ref([]),
}))
vi.mock('@/services/useLogFilters', () => ({
  useLogFilters: () => ({
    manualFilters: ref([]),
    systemFilters: ref([]),
    debouncedFilters: ref(),
  }),
}))
vi.mock('@/components/logdisplay/useLogActions', () => ({
  useLogActions: () => ({}),
}))
vi.mock('@/services/useBreakpoints', () => ({
  useBreakpoints: () => ({ mdAndDown: ref(false) }),
}))
vi.mock('@/services/useCurrentUser', () => ({
  useCurrentUser: () => ({ preferredUsername: ref('alice') }),
}))
vi.mock('@/stores/availableWorkflows', () => ({
  useAvailableWorkflowsStore: () => ({ workflows: [] }),
}))

describe.each<[string, Component]>([
  ['LogDisplayComponent', LogDisplayComponent],
  ['LogSidePanelComponent', LogSidePanelComponent],
])('%s', (_, component) => {
  it('refreshes the task runs when logs with the same IDs are reloaded', async () => {
    provideHostWebserviceContext({
      getBaseUrl: () => 'https://example.test/fewswebservices',
      getAuthorizationHeaders: async () => new Headers(),
    })
    provideHostRefreshContext({ systemTick: ref(undefined) })
    const spy = vi
      .spyOn(PiWebserviceProvider.prototype, 'getTaskRuns')
      .mockResolvedValue({ taskRuns: [] } as never)
    const app = createApp({
      render: () => h(component, { logDisplay: { id: 'logs' } }),
    })
    app.use(createI18n({ legacy: false, locale: 'en', messages: { en } }))
    app.mount(document.createElement('div'))
    await vi.waitFor(() => expect(spy).toHaveBeenCalledTimes(1))

    logs.isLoading.value = true
    await nextTick()
    logs.isLoading.value = false

    await vi.waitFor(() => expect(spy).toHaveBeenCalledTimes(2))

    app.unmount()
    resetHostWebserviceContext()
    resetHostRefreshContext()
    vi.restoreAllMocks()
  })
})
