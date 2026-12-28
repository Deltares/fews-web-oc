import { describe, expect, test } from 'vite-plus/test'
import type { Report, ReportItem } from '@deltares/fews-pi-requests'
import {
  buildReportQuerySelection,
  readReportQuery,
  resolveReportSelection,
  withoutReportQuery,
  withReportQuery,
} from '@/lib/router/reportQuery'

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

const reports: Report[] = [
  {
    moduleInstanceId: 'BasinOverview',
    moduleInstanceName: 'Basin overview report',
    mimeType: 'text/html',
    items: [
      item('BasinOverview', 'run-2', '2026-12-24T00:00:00Z', true, 1),
      item('BasinOverview', 'run-1', '2026-12-23T00:00:00Z', false, 1),
    ],
  },
  {
    moduleInstanceId: 'StationSummary',
    moduleInstanceName: 'Station summary',
    mimeType: 'text/html',
    items: [
      item('StationSummary', 'run-a', '2026-12-24T00:00:00Z', true, 1),
      item('StationSummary', 'run-b', '2026-12-24T00:00:00Z', false, 1),
      item('StationSummary', 'run-b', '2026-12-24T00:00:00Z', false, 2),
    ],
  },
]

describe('reportQuery', () => {
  test('reads, updates, and strips report query params without touching other params', () => {
    const query = {
      sidePanel: 'share',
      'ui.theme': 'dark',
      report: 'BasinOverview',
      analysisTime: '2026-12-23T00:00:00Z',
    }
    expect(readReportQuery(query)).toEqual({
      report: 'BasinOverview',
      analysisTime: '2026-12-23T00:00:00Z',
      taskRunId: undefined,
      reportId: undefined,
    })

    expect(withoutReportQuery(query)).toEqual({
      sidePanel: 'share',
      'ui.theme': 'dark',
    })

    expect(
      withReportQuery(
        { sidePanel: 'tasks' },
        { report: 'BasinOverview', analysisTime: '2026-12-23T00:00:00Z' },
      ),
    ).toEqual({
      sidePanel: 'tasks',
      report: 'BasinOverview',
      analysisTime: '2026-12-23T00:00:00Z',
    })
  })

  test('returns undefined when no report query is present', () => {
    expect(readReportQuery({ sidePanel: 'share' })).toBeUndefined()
    expect(readReportQuery({})).toBeUndefined()
  })

  test('names the run and report id, so another run is not taken for it', () => {
    expect(buildReportQuerySelection(reports[1], reports[1].items[2])).toEqual({
      report: 'StationSummary',
      analysisTime: '2026-12-24T00:00:00Z',
      taskRunId: 'run-b',
      reportId: '2',
    })

    // FEWS ran again for the same analysis time
    const link = buildReportQuerySelection(reports[0], reports[0].items[0])
    const rerun = {
      ...reports[0],
      items: [{ ...reports[0].items[0], taskRunId: 'run-3' }],
    }
    expect(resolveReportSelection([rerun], link).status).toBe('missing')
    // A time alone does not say which run was meant
    expect(
      resolveReportSelection(reports, {
        report: 'BasinOverview',
        analysisTime: '2026-12-23T00:00:00Z',
      }).status,
    ).toBe('missing')
  })

  test('resolves current report by default and matches requested report and time', () => {
    expect(resolveReportSelection(reports, undefined)).toEqual({
      status: 'found',
      report: reports[0],
      item: reports[0].items[0],
    })

    expect(
      resolveReportSelection(reports, {
        report: 'BasinOverview',
        taskRunId: 'run-1',
        reportId: '1',
      }),
    ).toEqual({
      status: 'found',
      report: reports[0],
      item: reports[0].items[1],
    })

    expect(
      resolveReportSelection(reports, {
        report: 'StationSummary',
        analysisTime: '2026-12-24T00:00:00Z',
        taskRunId: 'run-b',
        reportId: '2',
      }),
    ).toEqual({
      status: 'found',
      report: reports[1],
      item: reports[1].items[2],
    })
  })

  test('reports missing selection instead of silently falling back', () => {
    expect(
      resolveReportSelection(reports, {
        report: 'BasinOverview',
        analysisTime: '2026-12-01T00:00:00Z',
      }),
    ).toEqual({
      status: 'missing',
      report: reports[0],
      requested: {
        report: 'BasinOverview',
        analysisTime: '2026-12-01T00:00:00Z',
      },
      hasCurrent: true,
    })

    expect(
      resolveReportSelection(reports, {
        report: 'RemovedReport',
        analysisTime: '2026-12-24T00:00:00Z',
      }),
    ).toEqual({
      status: 'missing',
      requested: {
        report: 'RemovedReport',
        analysisTime: '2026-12-24T00:00:00Z',
      },
      hasCurrent: true,
    })

    expect(resolveReportSelection([], undefined)).toEqual({ status: 'empty' })
  })
})
