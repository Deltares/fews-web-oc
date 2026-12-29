import {
  provideHostRefreshContext,
  provideHostWebserviceContext,
} from '@deltares/fews-web-oc-composables'
import type {
  ForecasterNoteGroup,
  LogsDisplay,
} from '@deltares/fews-pi-requests'
import { defineComponent, h, ref } from 'vue'
import { frame, frameProps, type FrameProps } from '@/components/ui/storyFrame'
import { i18n, setI18nLanguage } from '@/plugins/i18n'
import { configManager } from '@/services/application-config'
import LogLevelFilter from './LogLevelFilter.vue'
import LogSidePanelComponent from './LogSidePanelComponent.vue'

export const Multiple = defineComponent(() => {
  const levels = ref(['INFO'])
  return () =>
    h('div', [
      h(LogLevelFilter, {
        modelValue: levels.value,
        'onUpdate:modelValue': (value: string[]) => {
          levels.value = value
        },
      }),
      h('output', levels.value.join(',')),
    ])
})

const MINUTE_IN_MS = 60 * 1000

function message(
  index: number,
  level: string,
  text: string,
  eventAcknowledged = false,
) {
  return {
    id: `note-${index}`,
    taskRunId: `note-${index}`,
    text,
    level,
    code: 'Note',
    user: 'alex',
    eventAcknowledged,
    entryTime: new Date(Date.UTC(2026, 0, 14, 12) - index * 17 * MINUTE_IN_MS)
      .toISOString()
      .replace('.000Z', 'Z'),
  }
}

/** Newest first; more than fits in the panel */
const manualLogs = [
  message(0, 'WARN', 'Newest: import of rainfall is late'),
  message(1, 'ERROR', 'Pumping station does not respond'),
  message(2, 'INFO', 'Forecast approved'),
  message(3, 'WARN', 'Gauge upstream is out of order', true),
  message(4, 'ERROR', 'Dike watch has been called', true),
  ...Array.from({ length: 12 }, (_, i) =>
    message(5 + i, 'INFO', `Shift report ${i + 1}`),
  ),
  message(17, 'INFO', 'Oldest: start of the shift'),
]

const systemLogs = [
  { ...message(2, 'ERROR', 'Workflow failed'), id: 'system-1' },
  { ...message(2, 'WARN', 'Missing values'), id: 'system-2' },
].map((log) => ({ ...log, taskRunId: 'task-1', code: 'Import' }))

function mockRequests() {
  const baseUrl = `${window.location.origin}/test-fews`
  configManager.update({ VITE_FEWS_WEBSERVICES_URL: baseUrl })
  provideHostWebserviceContext({
    getBaseUrl: () => baseUrl,
    getAuthorizationHeaders: () => Promise.resolve(new Headers()),
  })
  provideHostRefreshContext({ systemTick: ref<Date>() })
  const originalFetch = window.fetch.bind(window)
  window.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    const url = input instanceof Request ? input.url : String(input)
    if (!url.includes('/test-fews/')) return originalFetch(input, init)
    const logs = url.includes('logType=manual') ? manualLogs : systemLogs
    return Promise.resolve(Response.json({ logs, taskRuns: [], workflows: [] }))
  }) as typeof window.fetch
}

const logDisplay = {
  id: 'logs',
  name: 'Logs',
  systemLog: { logLevel: 'INFO' },
  manualLog: { noteGroupId: 'notes' },
} as unknown as LogsDisplay

const noteGroup = {
  id: 'notes',
  name: 'Notes',
  note: {
    eventCodeId: 'Note',
    maxNumberOfLines: 5,
    maxNumberOfCharactersInLine: 80,
  },
} as unknown as ForecasterNoteGroup

/** The side panel of the message board, with messages of every level */
export const SidePanel = defineComponent({
  props: {
    ...frameProps,
    preset: { type: String, default: undefined },
    locale: { type: String, default: 'en-GB' },
    width: { type: Number, default: 400 },
  },
  setup(props) {
    mockRequests()
    void setI18nLanguage(i18n, props.locale)
    return () =>
      frame(props as FrameProps, () =>
        h(
          'aside',
          {
            style: `display: flex; flex-direction: column; width: ${props.width}px; height: 640px`,
          },
          [
            h(LogSidePanelComponent, {
              logDisplay,
              noteGroup,
              taskRunId: undefined,
            }),
          ],
        ),
      )
  },
})
