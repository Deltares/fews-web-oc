import {
  provideHostRefreshContext,
  provideHostWebserviceContext,
} from '@deltares/fews-web-oc-composables'
import type { LogsDisplay } from '@deltares/fews-pi-requests'
import { defineComponent, h, ref, type Component } from 'vue'
import { frame, frameProps, type FrameProps } from '@/components/ui/storyFrame'
import { configManager } from '@/services/application-config'
import LogDisplayComponent from './LogDisplayComponent.vue'
import LogSidePanelComponent from './LogSidePanelComponent.vue'

const DAY_IN_MS = 24 * 60 * 60 * 1000

/** Five days of logs, eight tasks a day, from noon UTC back */
const logs = Array.from({ length: 40 }, (_, i) => ({
  id: `log-${i}`,
  taskRunId: `task-${i}`,
  text: `Message ${(i % 8) + 1} of day ${Math.floor(i / 8) + 1}`,
  level: 'INFO',
  code: 'Import',
  entryTime: new Date(
    Date.UTC(2026, 0, 14, 12) -
      Math.floor(i / 8) * DAY_IN_MS -
      (i % 8) * 60 * 1000,
  )
    .toISOString()
    .replace('.000Z', 'Z'),
}))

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
    return Promise.resolve(Response.json({ logs, taskRuns: [], workflows: [] }))
  }) as typeof window.fetch
}

const logDisplay = {
  id: 'logs',
  name: 'Logs',
  systemLog: { logLevel: 'INFO' },
} as unknown as LogsDisplay

function storyOf(component: Component, style: string) {
  return defineComponent({
    props: frameProps,
    setup(props) {
      mockRequests()
      return () =>
        frame(props as FrameProps, () =>
          h('div', { style: `display: flex; ${style}` }, [
            h(component, { logDisplay }),
          ]),
        )
    },
  })
}

export const Display = storyOf(LogDisplayComponent, 'height: 600px')

export const SidePanel = storyOf(
  LogSidePanelComponent,
  'flex-direction: column; width: 420px; height: 600px',
)
