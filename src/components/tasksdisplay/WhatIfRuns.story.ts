import {
  provideHostRefreshContext,
  provideHostWebserviceContext,
} from '@deltares/fews-web-oc-composables'
import { defineAsyncComponent, defineComponent, h, onMounted, ref } from 'vue'

import { frame, frameProps, type FrameProps } from '@/components/ui/storyFrame'
import { TaskStatus } from '@/lib/taskruns'
import { i18n, setI18nLanguage } from '@/plugins/i18n'
import { configManager } from '@/services/application-config'
import { provideSidePanelControl } from '@/services/useSidePanelControl'
import type { WhatIfRun } from '@/stores/whatIfRuns'
import { provideStoryRoute } from './whatIfStoryRoute'

// The stores make their webservice clients with the URL that is set here
const loadRows = () => import('./WhatIfRuns.vue')

// oxlint-disable-next-line weboc/no-computer-clock
const now = Date.now()
const minutes = (count: number) => now + count * 60_000

function run(taskId: string, changes: Partial<WhatIfRun>): WhatIfRun {
  return {
    taskId,
    name: taskId,
    workflowId: 'with-expected-time',
    timeZeroTimestamp: minutes(-30),
    taskRunId: `run-${taskId}`,
    dispatchTimestamp: minutes(-6),
    ...changes,
  }
}

const usual = [
  run('Spill north', {
    status: TaskStatus.CompletedFullySuccessful,
    completionTimestamp: minutes(-1),
  }),
  run('Spill harbour', { status: TaskStatus.Running }),
  run('Spill south', {
    status: TaskStatus.CompletePartlySuccessful,
    completionTimestamp: minutes(-2),
  }),
]

const others = [
  run('Just sent', { taskRunId: undefined, dispatchTimestamp: undefined }),
  run('No expected time', {
    workflowId: 'without-expected-time',
    status: TaskStatus.Running,
    dispatchTimestamp: minutes(-2.5),
  }),
  run('Slow', {
    status: TaskStatus.Running,
    dispatchTimestamp: minutes(-75),
  }),
  run('In vain', { status: TaskStatus.Failed }),
  run('Cancelled', { status: TaskStatus.Terminated }),
  run('Removed', { status: 'unknown' }),
  run(
    'A scenario with a name that is much longer than the panel to run tasks is wide',
    {
      status: TaskStatus.CompletePartlySuccessful,
      timeZeroTimestamp: minutes(-3 * 24 * 60),
    },
  ),
]

/** The runs as FEWS would give them; without an answer when it is offline */
function answerRequests(runs: WhatIfRun[], isOffline: boolean) {
  const baseUrl = `${window.location.origin}/test-fews`
  configManager.update({ VITE_FEWS_WEBSERVICES_URL: baseUrl })
  provideHostWebserviceContext({
    getBaseUrl: () => baseUrl,
    getAuthorizationHeaders: () => Promise.resolve(new Headers()),
  })
  provideHostRefreshContext({ systemTick: ref<Date>() })
  const toIso = (time?: number | null) =>
    time ? new Date(time).toISOString() : undefined
  const taskRuns = runs
    .filter((item) => item.taskRunId && item.status !== 'unknown')
    .map((item) => ({
      id: item.taskRunId,
      workflowId: item.workflowId,
      status: item.status,
      time0: toIso(item.timeZeroTimestamp),
      dispatchTime: toIso(item.dispatchTimestamp),
      completionTime: toIso(item.completionTimestamp),
      current: false,
    }))
  const workflows = ['with-expected-time', 'without-expected-time'].map(
    (id) => ({ id, name: id }),
  )
  const originalFetch = window.fetch.bind(window)
  window.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    const url = input instanceof Request ? input.url : String(input)
    if (!url.includes('/test-fews/')) return originalFetch(input, init)
    if (isOffline && url.includes('taskrun')) {
      return Promise.resolve(new Response('', { status: 503 }))
    }
    if (url.includes('taskrunstatus')) {
      return Promise.resolve(Response.json({ code: 'P', taskRunId: null }))
    }
    return Promise.resolve(
      Response.json({ taskRuns, workflows, moduleRunTimes: [] }),
    )
  }) as typeof window.fetch
}

function rowsStory(runs: WhatIfRun[], isOffline = false) {
  return defineComponent({
    props: { ...frameProps, locale: { type: String, default: 'en-GB' } },
    setup(props) {
      answerRequests(runs, isOffline)
      void setI18nLanguage(i18n, props.locale)
      provideStoryRoute('TopologySpatialDisplay')
      const opened = ref('')
      provideSidePanelControl(
        ['taskOverview'],
        () => {},
        (request) => (opened.value = JSON.stringify(request)),
      )
      const Rows = defineAsyncComponent(async () => {
        const [
          rows,
          { useWhatIfRunsStore },
          { useAvailableWorkflowsStore },
          { useTaskRunMonitorStore },
        ] = await Promise.all([
          loadRows(),
          import('@/stores/whatIfRuns'),
          import('@/stores/availableWorkflows'),
          import('@/stores/taskRunMonitor'),
        ])
        // The stores need the setup of a component
        return defineComponent({
          setup() {
            const workflows = useAvailableWorkflowsStore()
            const store = useWhatIfRunsStore()
            const monitor = useTaskRunMonitorStore()
            onMounted(async () => {
              await workflows.waitForFetch()
              for (const workflow of workflows.workflows) {
                workflow.expectedRuntimeSeconds =
                  workflow.id === 'with-expected-time' ? 600 : null
              }
              store.runs = structuredClone(runs)
              const waiting = runs.filter((item) => !item.taskRunId)
              waiting.forEach((item) => monitor.followByTaskId(item.taskId))
            })
            return () => h(rows.default)
          },
        })
      })
      return () =>
        frame(props as FrameProps, () => [
          h(Rows),
          h('output', { 'data-testid': 'opened' }, opened.value),
        ])
    },
  })
}

export const Usual = rowsStory(usual)
export const OtherStates = rowsStory(others)
export const Offline = rowsStory(
  [usual[1], run('Just sent', { taskRunId: undefined })],
  true,
)
