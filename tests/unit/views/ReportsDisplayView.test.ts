// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createApp, h, ref, shallowRef } from 'vue'
import ReportsDisplayView from '@/views/ReportsDisplayView.vue'
import { setDisplayTimeZone, SYSTEM_TIME_ZONE } from '@/lib/date/timeZone'
import { getDefaultSettings } from '@/lib/topology/componentSettings'
import { downloadFileWithXhr } from '@/lib/download'

const reports = shallowRef<unknown[]>([])

vi.mock('@/services/useReports', () => ({
  useReports: () => ({ reports }),
}))
vi.mock('@/services/useReport', () => ({
  useReport: () => ({ reportHtml: ref('') }),
  getReportUrl: () => 'report-url',
}))
vi.mock('@/services/application-config', () => ({
  configManager: { get: () => '' },
}))
vi.mock('@/lib/download', () => ({ downloadFileWithXhr: vi.fn() }))
vi.mock('@/lib/requests/transformRequest', () => ({
  getRequestHeaders: async () => ({}),
}))

const item = (taskRunId: string, timeZero: string, isCurrent: boolean) => ({
  moduleInstanceId: 'Report',
  taskRunId,
  reportId: 'summary',
  timeZero,
  isCurrent,
})

beforeEach(() => {
  reports.value = []
  setDisplayTimeZone('Europe/Amsterdam')
})
afterEach(() => setDisplayTimeZone(SYSTEM_TIME_ZONE))

test('shows the analysis time in the display time zone, not in requests and file names', async () => {
  const settings = getDefaultSettings()
  settings.report.analysisTimes = true
  settings.report.nonCurrentReports = true
  settings.report.downloadReport = true
  const root = document.body.appendChild(document.createElement('div'))
  const app = createApp({
    render: () => h(ReportsDisplayView, { settings }),
  })
  app.component('ReactiveIframe', { render: () => null })
  app.mount(root)

  reports.value = [
    {
      moduleInstanceId: 'Report',
      items: [
        item('1', '2026-12-24T00:00:00Z', true),
        item('2', '2026-12-23T00:00:00Z', false),
      ],
    },
  ]
  await vi.waitFor(() =>
    expect(root.textContent).toContain('24 Dec 2026, 01:00 (Current)'),
  )

  root
    .querySelector<HTMLButtonElement>('[aria-label="Download Report"]')!
    .click()
  await vi.waitFor(() =>
    expect(downloadFileWithXhr).toHaveBeenCalledWith(
      'report-url',
      '2026-12-24T00:00:00Z-Report',
      {},
    ),
  )
  app.unmount()
  root.remove()
})

test('shows a time that is not a date as it is', async () => {
  const settings = getDefaultSettings()
  settings.report.analysisTimes = true
  settings.report.nonCurrentReports = true
  const root = document.body.appendChild(document.createElement('div'))
  const app = createApp({
    render: () => h(ReportsDisplayView, { settings }),
  })
  app.component('ReactiveIframe', { render: () => null })
  app.mount(root)

  reports.value = [
    {
      moduleInstanceId: 'Report',
      items: [item('1', 'unknown run', true)],
    },
  ]
  await vi.waitFor(() =>
    expect(root.textContent).toContain('unknown run (Current)'),
  )
  app.unmount()
  root.remove()
})
