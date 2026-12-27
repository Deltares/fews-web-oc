import {
  provideHostRefreshContext,
  provideHostWebserviceContext,
} from '@deltares/fews-web-oc-composables'
import type {
  DataAnalysisDisplayElement,
  LogsDisplay,
} from '@deltares/fews-pi-requests'
import {
  type Component,
  defineAsyncComponent,
  defineComponent,
  h,
  ref,
  shallowRef,
} from 'vue'
import { frame, frameProps, type FrameProps } from '@/components/ui/storyFrame'
import type { Collection } from '@/lib/analysis'
import type { WorkflowItem } from '@/lib/workflows'
import { configManager } from '@/services/application-config'
import { systemTimeAuthority } from '@/services/system-time'

// Imported after the URL of the webservice is set
const LogDisplayComponent: Component = defineAsyncComponent(
  () => import('@/components/logdisplay/LogDisplayComponent.vue'),
)
const LogSidePanelComponent: Component = defineAsyncComponent(
  () => import('@/components/logdisplay/LogSidePanelComponent.vue'),
)
const WhatIfDisplay: Component = defineAsyncComponent(
  () => import('@/components/tasksdisplay/WhatIfDisplay.vue'),
)
const AnalysisDisplayComponent: Component = defineAsyncComponent(
  () => import('@/components/analysis/AnalysisDisplayComponent.vue'),
)

/**
 * Asks FEWS for its time as the app does at start. The test answers this and
 * all other requests to /test-fews, when it wants to.
 */
function start() {
  configManager.update({
    VITE_FEWS_WEBSERVICES_URL: `${globalThis.location.origin}/test-fews`,
  })
  provideHostWebserviceContext({
    getBaseUrl: () => configManager.get('VITE_FEWS_WEBSERVICES_URL'),
    getAuthorizationHeaders: () => Promise.resolve(new Headers()),
  })
  provideHostRefreshContext({ systemTick: ref<Date>() })
  systemTimeAuthority
    .syncFromBackend()
    .catch(() => systemTimeAuthority.setFallbackRunningNow())
}

function storyOf(render: () => ReturnType<typeof h>, style: string) {
  return defineComponent({
    props: frameProps,
    setup(props) {
      start()
      return () =>
        frame(props as FrameProps, () =>
          h('div', { style: `display: flex; ${style}` }, [render()]),
        )
    },
  })
}

const logDisplay = {
  id: 'logs',
  name: 'Logs',
  systemLog: { logLevel: 'INFO' },
} as unknown as LogsDisplay

export const LogDisplay = storyOf(
  () => h(LogDisplayComponent, { logDisplay }),
  'height: 600px',
)

export const LogSidePanel = storyOf(
  () => h(LogSidePanelComponent, { logDisplay }),
  'flex-direction: column; width: 420px; height: 600px',
)

const workflows = [
  { id: 'workflow', name: 'Workflow', whatIfTemplateId: 'template' },
] as WorkflowItem[]

export const WhatIf = storyOf(
  () => h(WhatIfDisplay, { workflows }),
  'flex-direction: column; width: 420px; height: 600px',
)

const collections = shallowRef<Collection[]>([])

export const Analysis = storyOf(() => {
  if (collections.value.length === 0) {
    collections.value = [
      {
        name: 'Default',
        settings: {
          startTime: new Date('2025-01-01T00:00:00Z'),
          endTime: new Date('2025-01-02T00:00:00Z'),
          liveUpdate: { enabled: true, daysBeforeNow: 2, daysAfterNow: 2 },
        },
        charts: [
          {
            id: 'chart',
            title: 'Water level',
            type: 'filter',
            requests: [
              {
                key: 'chart',
                request: 'rest/fewspiservice/v1/timeseries?filterId=filter',
              },
            ],
            subplot: { items: [] },
          },
        ],
      },
    ]
  }
  return h(AnalysisDisplayComponent, {
    collections: collections.value,
    'onUpdate:collections': (value: Collection[]) =>
      (collections.value = value),
    config: {
      id: 'analysis',
      filters: [],
      selectionPanel: {
        parameterSelection: {},
        moduleInstanceSelection: {},
        locationSelection: {},
        locationAttributeSelection: {},
      },
      toolBoxes: {},
    } as unknown as DataAnalysisDisplayElement,
  })
}, 'height: 600px')
