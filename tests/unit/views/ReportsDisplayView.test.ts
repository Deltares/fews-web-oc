// @vitest-environment jsdom
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from 'vite-plus/test'
import { createApp, h, nextTick, ref, shallowRef } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createPinia, setActivePinia } from 'pinia'
import type {
  Report,
  ReportItem,
  TopologyNode,
} from '@deltares/fews-pi-requests'
import ReportsDisplayView from '@/views/ReportsDisplayView.vue'
import ShareMenu from '@/components/share/ShareMenu.vue'
import { setDisplayTimeZone, SYSTEM_TIME_ZONE } from '@/lib/date/timeZone'
import { getDefaultSettings } from '@/lib/topology/componentSettings'
import { downloadFileWithXhr } from '@/lib/download'
import { i18n, setI18nLanguage } from '@/plugins/i18n'

const reports = shallowRef<Report[] | undefined>([])
const reportsError = ref(false)
const reloadReports = vi.fn(async () => {})

const reportHtml = ref('')
const isReportLoading = ref(false)
const reportError = ref(false)
const reloadReport = vi.fn(async () => {})

vi.mock('@/services/useReports', () => ({
  useReports: () => ({
    reports,
    error: reportsError,
    reload: reloadReports,
  }),
}))

vi.mock('@/services/useReport', () => ({
  useReport: () => ({
    reportHtml,
    isLoading: isReportLoading,
    error: reportError,
    reload: reloadReport,
  }),
  getReportUrl: () => 'report-url',
}))

vi.mock('@/services/application-config', () => ({
  configManager: { get: () => '' },
}))
vi.mock('@/lib/download', () => ({ downloadFileWithXhr: vi.fn() }))
vi.mock('@/lib/requests/transformRequest', () => ({
  getRequestHeaders: async () => ({}),
}))

const item = (
  moduleInstanceId: string,
  taskRunId: string,
  timeZero: string,
  isCurrent: boolean,
  reportId = 1,
): ReportItem => ({
  moduleInstanceId,
  taskRunId,
  reportId,
  timeZero,
  isCurrent,
})

const sampleReports = (): Report[] => [
  {
    moduleInstanceId: 'BasinOverview',
    moduleInstanceName: 'Basin overview report',
    mimeType: 'text/html',
    items: [
      item('BasinOverview', 'run-2', '2026-12-24T00:00:00Z', true),
      item('BasinOverview', 'run-1', '2026-12-23T00:00:00Z', false),
    ],
  },
]

async function mountView(options?: {
  initialPath?: string
  settings?: ReturnType<typeof getDefaultSettings>
  stubIframe?: boolean
}) {
  const settings = options?.settings ?? getDefaultSettings()
  settings.report.reportName = true
  settings.report.analysisTimes = true
  settings.report.nonCurrentReports = true
  settings.report.downloadReport = true

  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        path: '/:embed(embed)?/topology/:topologyId/node/:nodeId/reports',
        name: 'TopologyReports',
        component: { render: () => null },
      },
      {
        path: '/:embed(embed)?/topology/:topologyId/node/:nodeId/map',
        name: 'TopologySpatialDisplay',
        component: { render: () => null },
      },
    ],
  })

  await router.push(options?.initialPath ?? '/topology/main/node/basin/reports')
  await router.isReady()

  const root = document.body.appendChild(document.createElement('div'))
  const topologyNode = { id: 'basin', name: 'Basin' } as TopologyNode
  const app = createApp({
    render: () => h(ReportsDisplayView, { settings, topologyNode }),
  })
  app.use(router)
  app.use(i18n)
  if (options?.stubIframe ?? true) {
    app.component('ReactiveIframe', {
      props: ['src', 'title'],
      render() {
        return h('iframe', {
          'data-testid': 'stub-iframe',
          src: this.src,
          title: this.title,
        })
      },
    })
  }
  app.mount(root)

  return {
    root,
    router,
    unmount: () => {
      app.unmount()
      root.remove()
    },
  }
}

beforeEach(async () => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-25T02:00:00Z'))
  await setI18nLanguage(i18n, 'en-GB')
  setDisplayTimeZone('Europe/Amsterdam')

  reports.value = []
  reportsError.value = false
  reloadReports.mockClear()

  reportHtml.value = ''
  isReportLoading.value = false
  reportError.value = false
  reloadReport.mockClear()
  vi.mocked(downloadFileWithXhr).mockClear()
})

afterEach(async () => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  setDisplayTimeZone(SYSTEM_TIME_ZONE)
  await setI18nLanguage(i18n, 'en-GB')
})

describe('ReportsDisplayView', () => {
  test('shows time zone, live age, Current, frame title, and downloads with extension', async () => {
    const createUrlSpy = vi
      .spyOn(globalThis.URL, 'createObjectURL')
      .mockReturnValueOnce('blob:report-1')
    const revokeUrlSpy = vi
      .spyOn(globalThis.URL, 'revokeObjectURL')
      .mockImplementation(() => {})

    const mounted = await mountView()
    reports.value = sampleReports()
    reportHtml.value = '<h1>Basin overview</h1>'
    await nextTick()

    const trigger =
      mounted.root.querySelector<HTMLButtonElement>('[role="combobox"]')!
    expect(trigger.textContent).toContain(
      '24 Dec 2026, 01:00 CET · 26 h old · Current',
    )

    // Frame title = report name and analysis time
    const iframe = mounted.root.querySelector('iframe')!
    expect(iframe.title).toBe('Basin overview report — 24 Dec 2026, 01:00 CET')

    // No query written on initial default load
    expect(mounted.router.currentRoute.value.query).toEqual({})

    // Age follows the clock
    vi.advanceTimersByTime(60 * 60 * 1000)
    await nextTick()
    expect(trigger.textContent).toContain(
      '24 Dec 2026, 01:00 CET · 27 h old · Current',
    )

    // Download uses localized label, ISO timeZero, and file extension
    mounted.root
      .querySelector<HTMLButtonElement>('[aria-label="Download report"]')!
      .click()
    await vi.waitFor(() =>
      expect(downloadFileWithXhr).toHaveBeenCalledWith(
        'report-url',
        '2026-12-24T00:00:00Z-BasinOverview.html',
        {},
      ),
    )

    // Revokes blob URL on unmount
    expect(createUrlSpy).toHaveBeenCalledTimes(1)
    mounted.unmount()
    expect(revokeUrlSpy).toHaveBeenCalledWith('blob:report-1')
  })

  test('revokes previous blob URL when report HTML changes', async () => {
    let counter = 0
    vi.spyOn(globalThis.URL, 'createObjectURL').mockImplementation(
      () => `blob:report-${++counter}`,
    )
    const revokeUrlSpy = vi
      .spyOn(globalThis.URL, 'revokeObjectURL')
      .mockImplementation(() => {})

    const mounted = await mountView()
    reports.value = sampleReports()
    reportHtml.value = '<p>First</p>'
    await nextTick()
    expect(mounted.root.querySelector('iframe')?.getAttribute('src')).toBe(
      'blob:report-1',
    )

    reportHtml.value = '<p>Second</p>'
    await nextTick()
    expect(revokeUrlSpy).toHaveBeenCalledWith('blob:report-1')
    expect(mounted.root.querySelector('iframe')?.getAttribute('src')).toBe(
      'blob:report-2',
    )

    mounted.unmount()
    expect(revokeUrlSpy).toHaveBeenCalledWith('blob:report-2')
  })

  test('shows a time that is not a date as it is', async () => {
    const mounted = await mountView()
    reports.value = [
      {
        moduleInstanceId: 'BasinOverview',
        mimeType: 'text/html',
        items: [item('BasinOverview', '1', 'unknown run', true)],
      },
    ]
    reportHtml.value = '<p>Ok</p>'
    await nextTick()

    expect(mounted.root.textContent).toContain('unknown run · Current')
    mounted.unmount()
  })

  test('shows loading, report error with analysis time and retry, list error, and empty states', async () => {
    const mounted = await mountView()

    // Empty when no reports exist
    expect(mounted.root.querySelector('output')?.textContent).toContain(
      'No report available',
    )

    // Loading list of reports
    reports.value = undefined
    await nextTick()
    expect(mounted.root.querySelector('output')?.textContent).toContain(
      'Loading report',
    )

    // Reports list failed
    reportsError.value = true
    await nextTick()
    const listAlert = mounted.root.querySelector('[role="alert"]')!
    expect(listAlert.textContent).toContain(
      'The list of reports could not be loaded.',
    )
    listAlert.querySelector<HTMLButtonElement>('button')!.click()
    expect(reloadReports).toHaveBeenCalledTimes(1)

    // Loading single report
    reportsError.value = false
    reports.value = sampleReports()
    isReportLoading.value = true
    await nextTick()
    expect(mounted.root.querySelector('output')?.textContent).toContain(
      'Loading report',
    )

    // Report failed with analysis time and retry
    isReportLoading.value = false
    reportError.value = true
    await nextTick()
    const reportAlert = mounted.root.querySelector('[role="alert"]')!
    expect(reportAlert.textContent).toContain(
      'This report could not be loaded.',
    )
    expect(reportAlert.textContent).toContain(
      'Analysis time 24 Dec 2026, 01:00 CET',
    )
    reportAlert.querySelector<HTMLButtonElement>('button')!.click()
    expect(reloadReport).toHaveBeenCalledTimes(1)

    mounted.unmount()
  })

  test('restores selection from URL query, handles missing report link, and supports browser back', async () => {
    vi.spyOn(globalThis.URL, 'createObjectURL').mockReturnValue('blob:report-1')
    vi.spyOn(globalThis.URL, 'revokeObjectURL').mockImplementation(() => {})

    // Open direct link to older analysis time
    const mounted = await mountView({
      initialPath:
        '/topology/main/node/basin/reports?report=BasinOverview&analysisTime=2026-12-23T00:00:00Z&taskRunId=run-1&reportId=1&sidePanel=share',
    })
    reports.value = sampleReports()
    reportHtml.value = '<p>Older report</p>'
    await nextTick()

    const trigger =
      mounted.root.querySelector<HTMLButtonElement>('[role="combobox"]')!
    expect(trigger.textContent).toContain('23 Dec 2026, 01:00 CET · 50 h old')
    expect(mounted.router.currentRoute.value.query.sidePanel).toBe('share')

    // Navigate to a stale link that no longer exists
    await mounted.router.push({
      query: {
        report: 'BasinOverview',
        analysisTime: '2026-12-01T00:00:00Z',
        sidePanel: 'share',
      },
    })
    await nextTick()

    const alert = mounted.root.querySelector('[role="alert"]')!
    expect(alert.textContent).toContain('This report is no longer available.')
    expect(alert.textContent).toContain('Analysis time 1 Dec 2026, 01:00 CET')
    expect(mounted.root.querySelector('iframe')).toBeNull()

    // Click "Show current report" button -> the current item of the same report, keeping sidePanel
    alert.querySelector<HTMLButtonElement>('button')!.click()
    await vi.waitFor(() =>
      expect(mounted.router.currentRoute.value.query).toEqual({
        report: 'BasinOverview',
        sidePanel: 'share',
      }),
    )
    await nextTick()
    expect(trigger.textContent).toContain(
      '24 Dec 2026, 01:00 CET · 26 h old · Current',
    )

    // Browser back returns to the previous history entry
    mounted.router.back()
    await vi.waitFor(() =>
      expect(mounted.router.currentRoute.value.query.analysisTime).toBe(
        '2026-12-01T00:00:00Z',
      ),
    )
    await nextTick()
    expect(mounted.root.querySelector('[role="alert"]')?.textContent).toContain(
      'This report is no longer available.',
    )

    mounted.unmount()
  })

  test('preserves report query in ShareMenu link', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)

    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        {
          path: '/:embed(embed)?/topology/:topologyId/node/:nodeId/reports',
          name: 'TopologyReports',
          component: { render: () => null },
        },
      ],
    })
    await router.push(
      '/topology/main/node/basin/reports?report=BasinOverview&analysisTime=2026-12-23T00:00:00Z&sidePanel=share',
    )
    await router.isReady()

    const root = document.body.appendChild(document.createElement('div'))
    const app = createApp({ render: () => h(ShareMenu) })
    app.use(pinia)
    app.use(router)
    app.use(i18n)
    app.mount(root)
    await nextTick()

    const input = root.querySelector<HTMLInputElement>('input[readonly]')!
    const shared = new URL(input.value)
    expect(shared.searchParams.get('report')).toBe('BasinOverview')
    expect(shared.searchParams.get('analysisTime')).toBe('2026-12-23T00:00:00Z')

    app.unmount()
    root.remove()
  })

  test('renders German translations when locale is de-DE', async () => {
    await setI18nLanguage(i18n, 'de-DE')
    const mounted = await mountView()
    reports.value = sampleReports()
    reportError.value = true
    await nextTick()

    expect(mounted.root.textContent).toContain('Analysezeit')
    expect(mounted.root.textContent).toContain('26 Std. alt')
    expect(mounted.root.textContent).toContain('Aktuell')
    expect(mounted.root.textContent).toContain(
      'Dieser Bericht konnte nicht geladen werden.',
    )
    expect(mounted.root.textContent).toContain('Erneut versuchen')
    expect(
      mounted.root.querySelector('[aria-label="Bericht herunterladen"]'),
    ).not.toBeNull()

    mounted.unmount()
  })
})
