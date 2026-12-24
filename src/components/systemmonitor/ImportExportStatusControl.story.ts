import { defineComponent, h } from 'vue'

import SidePanelMoreTrigger from '@/components/sidepanel/SidePanelMoreTrigger.vue'
import SidePanelStatusMarks from '@/components/sidepanel/SidePanelStatusMarks.vue'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import { UiMenu } from '@/components/ui/menu'
import { frame, frameProps, type FrameProps } from '@/components/ui/storyFrame'
import { configManager } from '@/services/application-config'
import type { SidePanelStatus } from '@/services/useSidePanelStatus'
import ImportExportStatusControl from './ImportExportStatusControl.vue'

function feed(dataFeed: string, filesFailedCount: number) {
  return {
    mcId: 'mc',
    dataFeed,
    directory: `/import/${dataFeed}`,
    lastSuccessfulTime: '2026-01-01T12:00:00Z',
    lastSuccessfulTimeBackgroundColor: '#43a047',
    lastSuccessfulFile: 'file.nc',
    filesSuccessfulCount: 4,
    filesFailedCount,
  }
}

/** Imports with a failed feed; the export status cannot be requested. */
function mockStatusRequests() {
  const baseUrl = `${window.location.origin}/test-fews`
  configManager.update({ VITE_FEWS_WEBSERVICES_URL: baseUrl })
  const originalFetch = window.fetch.bind(window)
  window.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    const url = input instanceof Request ? input.url : String(input)
    if (url.includes('/import/status')) {
      return Promise.resolve(
        Response.json({
          importStatus: [
            feed('Rainfall', 0),
            feed(
              'A.Feed.With.A.Very.Long.Name.That.Does.Not.Fit.In.The.Row',
              0,
            ),
            feed('Weather', 1),
          ],
        }),
      )
    }
    if (url.includes('/export/status')) {
      return Promise.resolve(new Response(null, { status: 500 }))
    }
    return originalFetch(input, init)
  }) as typeof window.fetch
}

const buttons: [string, SidePanelStatus][] = [
  ['New failures', { count: 1, quiet: false, unavailable: false }],
  ['Seen failures', { count: 2, quiet: true, unavailable: false }],
  ['Not available', { count: 0, quiet: false, unavailable: true }],
  ['Seen, not available', { count: 3, quiet: true, unavailable: true }],
]

export const Panel = defineComponent({
  props: frameProps,
  setup(props) {
    mockStatusRequests()
    return () =>
      frame(props as FrameProps, () =>
        h('div', { style: 'display: flex; gap: 16px' }, [
          h('div', { style: 'width: 420px; height: 280px' }, [
            h(ImportExportStatusControl),
          ]),
          h(
            'div',
            { style: 'display: flex; flex-direction: column; gap: 4px' },
            buttons.map(([label, status]) =>
              h(
                UiIconButton,
                { icon: 'mdi-database-import-outline', label },
                () => h(SidePanelStatusMarks, { status }),
              ),
            ),
          ),
          // Without a rail: the menu button next to the button of one panel
          h(
            'div',
            { style: 'display: flex; align-items: start' },
            buttons.map(([label, status]) =>
              h(UiMenu, () =>
                h(SidePanelMoreTrigger, { label: `More: ${label}`, status }),
              ),
            ),
          ),
        ]),
      )
  },
})
