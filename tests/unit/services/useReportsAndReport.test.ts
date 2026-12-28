import { afterEach, describe, expect, test, vi } from 'vite-plus/test'
import { effectScope, ref } from 'vue'
import { PiWebserviceProvider } from '@deltares/fews-pi-requests'
import { useReports } from '@/services/useReports'
import { useReport } from '@/services/useReport'

vi.mock('@/lib/requests/transformRequest', () => ({
  createTransformRequestFn: () => async (request: Request) => request,
}))

afterEach(() => {
  vi.restoreAllMocks()
})

describe('useReports', () => {
  test('loads reports, handles failure, and clears error on reload', async () => {
    const getReports = vi
      .spyOn(PiWebserviceProvider.prototype, 'getReports')
      .mockRejectedValueOnce(new Error('network'))
      .mockResolvedValueOnce({
        reports: [
          {
            moduleInstanceId: 'RiverReport',
            mimeType: 'text/html',
            items: [],
          },
        ],
      })

    const ids = ref(['RiverReport'])
    const scope = effectScope()
    const state = scope.run(() => useReports('https://example.test', ids))!

    await vi.waitFor(() => expect(state.error.value).toBe(true))
    expect(state.reports.value).toBeUndefined()

    await state.reload()
    expect(state.error.value).toBe(false)
    expect(state.reports.value).toHaveLength(1)
    expect(getReports).toHaveBeenCalledTimes(2)

    ids.value = []
    await vi.waitFor(() => expect(state.reports.value).toEqual([]))
    expect(state.error.value).toBe(false)

    scope.stop()
  })

  test('ignores stale responses when moduleInstanceIds change', async () => {
    let resolveFirst!: (value: { reports: any[] }) => void
    const firstPromise = new Promise<{ reports: any[] }>((resolve) => {
      resolveFirst = resolve
    })

    vi.spyOn(PiWebserviceProvider.prototype, 'getReports')
      .mockReturnValueOnce(firstPromise as any)
      .mockResolvedValueOnce({
        reports: [
          { moduleInstanceId: 'Second', mimeType: 'text/html', items: [] },
        ],
      })

    const ids = ref(['First'])
    const scope = effectScope()
    const state = scope.run(() => useReports('https://example.test', ids))!

    ids.value = ['Second']
    await vi.waitFor(() =>
      expect(state.reports.value?.[0]?.moduleInstanceId).toBe('Second'),
    )

    resolveFirst({
      reports: [
        { moduleInstanceId: 'First', mimeType: 'text/html', items: [] },
      ],
    })
    await Promise.resolve()
    expect(state.reports.value?.[0]?.moduleInstanceId).toBe('Second')

    scope.stop()
  })
})

describe('useReport', () => {
  test('loads report HTML, handles failure, and clears error on reload', async () => {
    const getReport = vi
      .spyOn(PiWebserviceProvider.prototype, 'getReport')
      .mockRejectedValueOnce(new Error('timeout'))
      .mockResolvedValueOnce('<p>Report content</p>')

    const scope = effectScope()
    const state = scope.run(() =>
      useReport('https://example.test', {
        moduleInstanceId: 'RiverReport',
        taskRunId: 'run-1',
        reportId: 1,
      }),
    )!

    await vi.waitFor(() => expect(state.error.value).toBe(true))
    expect(state.reportHtml.value).toBe('')

    await state.reload()
    expect(state.error.value).toBe(false)
    expect(state.reportHtml.value).toBe('<p>Report content</p>')
    expect(getReport).toHaveBeenCalledTimes(2)

    scope.stop()
  })
})
