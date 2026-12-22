import { defineComponent, h, ref } from 'vue'
import ImportExportStatusSummary from './ImportExportStatusSummary.vue'
import type { ImportExportStatusItem } from './statusTypes'
import { useConfigStore } from '@/stores/config'
import { configManager } from '@/services/application-config'

const baseItem: ImportExportStatusItem = {
  mcId: 'mc-1',
  taskRunId: 'task-run-1',
  workflowId: 'wf-1',
  workflowName: 'Workflow 1',
  directory: '/import/dir',
  dataFeed: 'feed-1',
  dataFeedName: 'Feed Name 1',
  dataFeedDescription: 'Feed description 1',
  lastSuccessfulTime: '2026-01-01T12:00:00Z',
  lastSuccessfulTimeBackgroundColor: '#ccff99',
  lastSuccessfulFile: 'last-successful-file.csv',
  filesSuccessfulCount: 4,
  filesFailedCount: 1,
  status: 'OK',
  statusType: 'import',
}

type LogDisplayMode = 'system' | 'manual' | 'disabled'

function configureLogPanel(enabled: boolean, mode: LogDisplayMode = 'system') {
  configManager.update({
    VITE_FEWS_WEBSERVICES_URL: `${window.location.origin}/test-fews`,
  })

  const configStore = useConfigStore()
  configStore.general = {
    ...configStore.general,
    sidePanel: {
      ...configStore.general.sidePanel,
      logDisplay: {
        enabled,
        logDisplayId: 'log-display-1',
      },
    },
  }

  const originalFetch = window.fetch.bind(window)
  window.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    let payload: { logDisplays: Array<Record<string, unknown>> }

    if (mode === 'system') {
      payload = {
        logDisplays: [
          {
            id: 'log-display-1',
            name: 'system-enabled',
            manualLog: { noteGroupId: 'notes-1' },
            systemLog: { logLevel: 'INFO' },
          },
        ],
      }
    } else if (mode === 'manual') {
      payload = {
        logDisplays: [
          {
            id: 'log-display-1',
            name: 'manual-only',
            manualLog: { noteGroupId: 'notes-1' },
          },
        ],
      }
    } else {
      payload = { logDisplays: [] }
    }

    let url: string

    if (typeof input === 'string') {
      url = input
    } else if (input instanceof URL) {
      url = input.toString()
    } else {
      url = input.url
    }

    if (
      url.includes('logDisplays') ||
      url.includes('logDisplay') ||
      url.includes('fews')
    ) {
      return Promise.resolve(
        new Response(JSON.stringify(payload), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
    }

    return originalFetch(input, init)
  }) as typeof window.fetch
}

export const LogsEnabled = defineComponent(() => {
  const expanded = ref(true)
  const emittedTaskRunId = ref<string>()

  configureLogPanel(true, 'system')

  return () =>
    h('div', [
      h(ImportExportStatusSummary, {
        item: { ...baseItem, taskRunId: '  task-run-1  ' },
        expanded: expanded.value,
        'onUpdate:expanded': (value: boolean) => {
          expanded.value = value
        },
        onOpenSidePanel: (request) => {
          if (request.type === 'logDisplay') {
            emittedTaskRunId.value = request.props?.taskRunId
          }
        },
      }),
      h('div', { 'data-testid': 'emitted-task-run' }, emittedTaskRunId.value),
    ])
})

export const ManualOnlyLogs = defineComponent(() => {
  const expanded = ref(true)

  configureLogPanel(true, 'manual')

  return () =>
    h(ImportExportStatusSummary, {
      item: { ...baseItem, taskRunId: 'task-run-3' },
      expanded: expanded.value,
      'onUpdate:expanded': (value: boolean) => {
        expanded.value = value
      },
    })
})

export const LogsDisabled = defineComponent(() => {
  const expanded = ref(true)
  const emittedTaskRunId = ref<string>()

  configureLogPanel(false, 'disabled')

  return () =>
    h('div', [
      h(ImportExportStatusSummary, {
        item: { ...baseItem, taskRunId: 'task-run-2' },
        expanded: expanded.value,
        'onUpdate:expanded': (value: boolean) => {
          expanded.value = value
        },
        onOpenSidePanel: (request) => {
          if (request.type === 'logDisplay') {
            emittedTaskRunId.value = request.props?.taskRunId
          }
        },
      }),
      h('div', { 'data-testid': 'emitted-task-run' }, emittedTaskRunId.value),
    ])
})

export const OptionalFieldsMissing = defineComponent(() => {
  const expanded = ref(true)

  configureLogPanel(true, 'system')

  return () =>
    h(ImportExportStatusSummary, {
      item: {
        ...baseItem,
        taskRunId: undefined,
        workflowId: ' ',
        workflowName: '',
        status: undefined,
        dataFeedName: ' ',
        dataFeedDescription: '',
      },
      expanded: expanded.value,
      'onUpdate:expanded': (value: boolean) => {
        expanded.value = value
      },
    })
})

export const Collapsed = defineComponent(() => {
  const expanded = ref(false)

  configureLogPanel(true, 'system')

  return () =>
    h(ImportExportStatusSummary, {
      item: baseItem,
      expanded: expanded.value,
      'onUpdate:expanded': (value: boolean) => {
        expanded.value = value
      },
    })
})

/** The last run and the age of the last success do not always agree. */
export const ResultAndAge = defineComponent(() => {
  configureLogPanel(false, 'disabled')
  const items: Partial<ImportExportStatusItem>[] = [
    // Went well, but long ago
    { filesFailedCount: 0, lastSuccessfulTimeBackgroundColor: '#ff0000' },
    // Failed, shortly after a success
    { filesSuccessfulCount: 0, lastSuccessfulTimeBackgroundColor: '#d0f5a9' },
  ]
  return () =>
    h(
      'div',
      { style: { width: '400px' } },
      items.map((item) =>
        h(ImportExportStatusSummary, { item: { ...baseItem, ...item } }),
      ),
    )
})

export const StatusIcons = defineComponent(() => {
  const items: Partial<ImportExportStatusItem>[] = [
    { filesFailedCount: 0, lastSuccessfulTimeBackgroundColor: '#d0e9c6' },
    { filesFailedCount: 2, lastSuccessfulTimeBackgroundColor: '#f2dede' },
    {
      filesFailedCount: 2,
      filesSuccessfulCount: 0,
      lastSuccessfulTimeBackgroundColor: '#ff0000',
    },
    {
      filesFailedCount: 0,
      filesSuccessfulCount: 0,
      lastSuccessfulTime: undefined,
      lastSuccessfulTimeBackgroundColor: '#ffffff',
    },
    { suspended: true, lastSuccessfulTimeBackgroundColor: '#d0e9c6' },
  ]

  configureLogPanel(false, 'disabled')

  return () =>
    h(
      'div',
      { style: { width: '400px' } },
      items.map((item) =>
        h(ImportExportStatusSummary, {
          class: 'ma-2',
          item: { ...baseItem, ...item },
        }),
      ),
    )
})
