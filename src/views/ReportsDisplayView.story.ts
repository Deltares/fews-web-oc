import type { Report, TopologyNode } from '@deltares/fews-pi-requests'
import { defineComponent, h, onBeforeUnmount, ref } from 'vue'
import { useRouter } from 'vue-router'
import {
  frame,
  frameProps,
  matrixOf,
  type FrameProps,
} from '@/components/ui/storyFrame'
import { setDisplayTimeZone } from '@/lib/date/timeZone'
import { getDefaultSettings } from '@/lib/topology/componentSettings'
import { configManager } from '@/services/application-config'
import { systemTimeAuthority } from '@/services/system-time'
import ReportsDisplayView from './ReportsDisplayView.vue'

const FAKE_BASE_URL = '/test-fews-reports'

const singleReport: Report[] = [
  {
    moduleInstanceId: 'DailyOverview',
    moduleInstanceName: 'Daily basin overview report',
    mimeType: 'text/html',
    items: [
      {
        moduleInstanceId: 'DailyOverview',
        taskRunId: 'run-2',
        reportId: 1,
        timeZero: '2026-12-24T00:00:00Z',
        isCurrent: true,
      },
      {
        moduleInstanceId: 'DailyOverview',
        taskRunId: 'run-1',
        reportId: 1,
        timeZero: '2026-12-23T00:00:00Z',
        isCurrent: false,
      },
    ],
  },
]

const multiReports: Report[] = [
  ...singleReport,
  {
    moduleInstanceId: 'StationStatus',
    moduleInstanceName: 'Station status summary',
    mimeType: 'text/html',
    items: [
      {
        moduleInstanceId: 'StationStatus',
        taskRunId: 'run-10',
        reportId: 1,
        timeZero: '2026-12-24T00:00:00Z',
        isCurrent: true,
      },
    ],
  },
]

const tallReportHtml = `<!DOCTYPE html>
<html lang="en">
  <head>
    <style>
      body { font-family: Georgia, serif; color: #111; line-height: 1.5; max-width: 720px; margin: 24px auto; }
      h1 { font-size: 24px; margin-bottom: 8px; }
      h2 { font-size: 18px; margin-top: 24px; }
      table { border-collapse: collapse; width: 100%; margin-top: 12px; }
      th, td { border: 1px solid #ccc; padding: 6px 10px; text-align: left; }
    </style>
  </head>
  <body>
    <h1>River Basin Monitoring System</h1>
    <h2>Daily basin overview report</h2>
    <p><em>Report produced on 24 Dec 2026 at 01:15.</em></p>
    ${Array.from(
      { length: 14 },
      (_, i) =>
        `<p>Section ${i + 1}: Discharge levels across Upstream Station North, Central Weir, and Harbor Gauge remain within normal seasonal thresholds for the 48-hour forecast window.</p>`,
    ).join('')}
  </body>
</html>`

const wideReportHtml = `<!DOCTYPE html>
<html lang="en">
  <head>
    <style>
      body { font-family: sans-serif; color: #111; }
      table { border-collapse: collapse; width: 1600px; }
      th, td { border: 1px solid #ccc; padding: 8px 12px; white-space: nowrap; }
    </style>
  </head>
  <body>
    <h1>Wide Station Matrix</h1>
    <table>
      <thead>
        <tr>${Array.from({ length: 16 }, (_, i) => `<th>Metric ${i + 1}</th>`).join('')}</tr>
      </thead>
      <tbody>
        <tr>${Array.from({ length: 16 }, (_, i) => `<td>Value ${(i + 1) * 10}</td>`).join('')}</tr>
      </tbody>
    </table>
  </body>
</html>`

function makeTopologyNode(reports: Report[]): TopologyNode {
  return {
    id: 'story-report-node',
    name: 'Basin reports',
    reportDisplay: {
      reports: reports.map((r) => ({ moduleInstanceId: r.moduleInstanceId })),
    },
  } as TopologyNode
}

function makeSettings() {
  const settings = getDefaultSettings()
  settings.report.reportName = true
  settings.report.analysisTimes = true
  settings.report.nonCurrentReports = true
  settings.report.downloadReport = true
  return settings
}

type Scenario =
  | 'default'
  | 'wide'
  | 'loading'
  | 'report-failed'
  | 'list-failed'
  | 'empty'
  | 'missing'
  | 'multiple'

function createReportStory(scenario: Scenario) {
  return defineComponent({
    props: frameProps,
    setup(props) {
      setDisplayTimeZone('Europe/Amsterdam')
      systemTimeAuthority.setFallbackRunningNow(
        new Date('2026-12-25T02:00:00Z'),
      )

      const baseUrl = `${globalThis.location.origin}${FAKE_BASE_URL}`
      configManager.update({ VITE_FEWS_WEBSERVICES_URL: baseUrl })

      const router = useRouter()
      if (scenario === 'missing') {
        void router.replace({
          query: {
            report: 'DailyOverview',
            analysisTime: '2026-12-01T00:00:00Z',
          },
        })
      } else {
        void router.replace({ query: {} })
      }

      const failNextReport = ref(scenario === 'report-failed')
      const failNextList = ref(scenario === 'list-failed')
      const originalFetch = globalThis.fetch.bind(globalThis)

      globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
        const url = input instanceof Request ? input.url : String(input)
        if (!url.includes(FAKE_BASE_URL)) return originalFetch(input, init)
        const parsed = new URL(url, globalThis.location.origin)

        if (parsed.pathname.endsWith('/report')) {
          if (scenario === 'loading') {
            return new Promise<Response>(() => {})
          }
          if (failNextReport.value) {
            failNextReport.value = false
            return Promise.resolve(
              new Response('Server error', { status: 500 }),
            )
          }
          const html =
            scenario === 'wide'
              ? wideReportHtml
              : parsed.searchParams.get('taskRunId') === 'run-1'
                ? '<html><body><h1>Historical overview (23 Dec 2026)</h1></body></html>'
                : tallReportHtml
          return Promise.resolve(
            new Response(html, {
              status: 200,
              headers: { 'Content-Type': 'text/html' },
            }),
          )
        }

        if (parsed.pathname.endsWith('/reports')) {
          if (failNextList.value) {
            failNextList.value = false
            return Promise.resolve(new Response('List error', { status: 500 }))
          }
          const list =
            scenario === 'empty'
              ? []
              : scenario === 'multiple'
                ? multiReports
                : singleReport
          return Promise.resolve(Response.json({ reports: list }))
        }

        return originalFetch(input, init)
      }) as typeof globalThis.fetch

      onBeforeUnmount(() => {
        globalThis.fetch = originalFetch
      })

      const node = makeTopologyNode(
        scenario === 'multiple' ? multiReports : singleReport,
      )
      const settings = makeSettings()

      return () =>
        frame(props as FrameProps, () =>
          h(
            'div',
            {
              style:
                'width: 100%; height: 460px; border: 1px solid var(--ui-border);',
              'data-testid': 'reports-story-shell',
            },
            [
              h(ReportsDisplayView, {
                topologyNode: node,
                settings,
                syncQuery: true,
              }),
            ],
          ),
        )
    },
  })
}

export const Default = createReportStory('default')
export const WideReport = createReportStory('wide')
export const Loading = createReportStory('loading')
export const ReportFailed = createReportStory('report-failed')
export const ListFailed = createReportStory('list-failed')
export const Empty = createReportStory('empty')
export const NoLongerAvailable = createReportStory('missing')
export const MultipleReports = createReportStory('multiple')
export const Matrix = matrixOf(Default, ReportFailed)
