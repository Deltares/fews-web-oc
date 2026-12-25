import type { Report, TopologyNode } from '@deltares/fews-pi-requests'
import { defineComponent, h, onBeforeUnmount } from 'vue'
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

const paragraphs = Array.from(
  { length: 30 },
  (_, i) => `<p>Section ${i + 1}: water levels are within the usual range.</p>`,
).join('')
/** A document without doctype renders in quirks mode */
const reportDocument = (
  body: string,
  style = '',
  doctype = '<!DOCTYPE html>',
) =>
  `${doctype}<html lang="en"><head><style>${style}</style></head><body>${body}</body></html>`

const wideTable = `<table style="width: 1600px"><tr><td>Wide table</td></tr></table>`
const fullWidth = 'body { width: 100%; }'
const viewportBlock = '<div style="width: 100vw">As wide as the frame</div>'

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

interface Scenario {
  reports?: Report[]
  /** The document of a report; undefined keeps it loading */
  html?: string
  failFirst?: 'report' | 'reports'
  query?: Record<string, string>
}

const historicalHtml = reportDocument(
  '<h1>Historical overview (23 Dec 2026)</h1>',
  '',
  '',
)

/** Answers the report requests of the view, everything else as before */
function fakeFews(scenario: Scenario, originalFetch: typeof fetch) {
  let failure = scenario.failFirst

  function respond(url: URL): Promise<Response> {
    const request = url.pathname.split('/').at(-1)
    if (failure === request) {
      failure = undefined
      return Promise.resolve(new Response('Server error', { status: 500 }))
    }
    if (request === 'reports') {
      const reports = scenario.reports ?? singleReport
      return Promise.resolve(Response.json({ reports }))
    }
    if (scenario.html === undefined) return new Promise<Response>(() => {})
    const isHistorical = url.searchParams.get('taskRunId') === 'run-1'
    return Promise.resolve(
      new Response(isHistorical ? historicalHtml : scenario.html, {
        headers: { 'Content-Type': 'text/html' },
      }),
    )
  }

  return ((input: RequestInfo | URL, init?: RequestInit) => {
    const url = input instanceof Request ? input.url : String(input)
    if (!url.includes(FAKE_BASE_URL)) return originalFetch(input, init)
    return respond(new URL(url, globalThis.location.origin))
  }) as typeof fetch
}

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

      void useRouter().replace({ query: scenario.query ?? {} })

      const originalFetch = globalThis.fetch.bind(globalThis)
      globalThis.fetch = fakeFews(scenario, originalFetch)
      onBeforeUnmount(() => {
        globalThis.fetch = originalFetch
      })

      const node = makeTopologyNode(scenario.reports ?? singleReport)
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

export const Default = createReportStory({ html: tallReportHtml })
export const NoDoctype = createReportStory({
  html: reportDocument(paragraphs, '', ''),
})
export const FullWidthBody = createReportStory({
  html: reportDocument(paragraphs, fullWidth),
})
export const FullWidthNoDoctype = createReportStory({
  html: reportDocument(paragraphs, fullWidth, ''),
})
export const ViewportBlock = createReportStory({
  html: reportDocument(viewportBlock + paragraphs),
})
export const WideReport = createReportStory({
  html: wideReportHtml.replace('</body>', `${paragraphs}</body>`),
})
export const WideNoDoctype = createReportStory({
  html: reportDocument(wideTable + paragraphs, '', ''),
})
export const WideFullWidthBody = createReportStory({
  html: reportDocument(wideTable + paragraphs, fullWidth),
})
export const Loading = createReportStory({})
export const ReportFailed = createReportStory({
  html: tallReportHtml,
  failFirst: 'report',
})
export const ListFailed = createReportStory({
  html: tallReportHtml,
  failFirst: 'reports',
})
export const Empty = createReportStory({ reports: [] })
export const NoLongerAvailable = createReportStory({
  html: tallReportHtml,
  query: {
    report: 'DailyOverview',
    analysisTime: '2026-12-01T00:00:00Z',
    taskRunId: 'run-0',
    reportId: '1',
  },
})
export const MultipleReports = createReportStory({
  html: tallReportHtml,
  reports: multiReports,
})
export const Matrix = matrixOf(Default, ReportFailed)
