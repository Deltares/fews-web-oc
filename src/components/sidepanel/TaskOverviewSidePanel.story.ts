import {
  provideHostRefreshContext,
  provideHostWebserviceContext,
} from '@deltares/fews-web-oc-composables'
import { defineComponent, h, ref } from 'vue'

import { frame, frameProps, type FrameProps } from '@/components/ui/storyFrame'
import { configManager } from '@/services/application-config'
import TaskOverviewSidePanel from './TaskOverviewSidePanel.vue'

/** A web service with one workflow and no task runs. */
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
    return Promise.resolve(
      Response.json({
        workflows: [{ id: 'forecast', name: 'Forecast' }],
        moduleRunTimes: [],
        taskRuns: [],
      }),
    )
  }) as typeof window.fetch
}

export const Empty = defineComponent({
  props: frameProps,
  setup(props) {
    mockRequests()
    return () =>
      frame(props as FrameProps, () =>
        h(
          'div',
          { style: 'width: 420px; height: 400px', 'data-testid': 'panel' },
          [h(TaskOverviewSidePanel)],
        ),
      )
  },
})
