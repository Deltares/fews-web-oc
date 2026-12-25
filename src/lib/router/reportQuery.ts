import type { Report, ReportItem } from '@deltares/fews-pi-requests'
import type {
  LocationQuery,
  LocationQueryRaw,
  LocationQueryValue,
} from 'vue-router'

export const REPORT_QUERY_KEYS = [
  'report',
  'analysisTime',
  'taskRunId',
  'reportId',
] as const

export interface ReportQuerySelection {
  report?: string
  analysisTime?: string
  taskRunId?: string
  reportId?: string
}

export type ResolvedReportSelection =
  | { status: 'empty' }
  | { status: 'found'; report: Report; item: ReportItem | undefined }
  | {
      status: 'missing'
      report?: Report
      requested: ReportQuerySelection
      hasCurrent: boolean
    }

function firstQueryString(
  value: LocationQueryValue | LocationQueryValue[] | undefined,
): string | undefined {
  const raw = Array.isArray(value) ? value[0] : value
  return typeof raw === 'string' && raw.length > 0 ? raw : undefined
}

export function readReportQuery(
  query: LocationQuery | undefined,
): ReportQuerySelection | undefined {
  if (!query) return undefined
  const report = firstQueryString(query.report)
  const analysisTime = firstQueryString(query.analysisTime)
  const taskRunId = firstQueryString(query.taskRunId)
  const reportId = firstQueryString(query.reportId)

  if (!report && !analysisTime && !taskRunId && !reportId) {
    return undefined
  }
  return { report, analysisTime, taskRunId, reportId }
}

export function withoutReportQuery(query: LocationQuery): LocationQueryRaw {
  const next: LocationQueryRaw = {}
  const excluded = new Set<string>(REPORT_QUERY_KEYS)
  for (const [key, value] of Object.entries(query)) {
    if (!excluded.has(key)) {
      next[key] = value
    }
  }
  return next
}

export function withReportQuery(
  query: LocationQuery,
  selection: ReportQuerySelection | undefined,
): LocationQueryRaw {
  const next = withoutReportQuery(query)
  if (!selection) return next
  if (selection.report) next.report = selection.report
  if (selection.analysisTime) next.analysisTime = selection.analysisTime
  if (selection.taskRunId) next.taskRunId = selection.taskRunId
  if (selection.reportId) next.reportId = selection.reportId
  return next
}

export function buildReportQuerySelection(
  report: Report,
  item?: ReportItem,
): ReportQuerySelection {
  if (!item) return { report: report.moduleInstanceId }
  return {
    report: report.moduleInstanceId,
    analysisTime: item.timeZero,
    taskRunId: item.taskRunId,
    reportId: String(item.reportId),
  }
}

/**
 * On the run and report id: FEWS can run again for the same analysis time, which
 * is only kept in a link to say what is missing.
 */
function matchesItem(
  item: ReportItem,
  selection: ReportQuerySelection,
): boolean {
  return (
    item.taskRunId === selection.taskRunId &&
    String(item.reportId) === selection.reportId
  )
}

export function defaultReportItem(report: Report): ReportItem | undefined {
  return report.items.find((item) => item.isCurrent) ?? report.items[0]
}

export function resolveReportSelection(
  reports: readonly Report[],
  selection: ReportQuerySelection | undefined,
): ResolvedReportSelection {
  if (!selection) {
    if (reports.length === 0) return { status: 'empty' }
    const report =
      reports.find((r) => r.items.some((i) => i.isCurrent)) ?? reports[0]
    return { status: 'found', report, item: defaultReportItem(report) }
  }

  let candidates: readonly Report[] = reports
  let matchedReport: Report | undefined

  if (selection.report !== undefined) {
    matchedReport = reports.find((r) => r.moduleInstanceId === selection.report)
    if (!matchedReport) {
      const hasCurrent = reports.some((r) => r.items.length > 0)
      return { status: 'missing', requested: selection, hasCurrent }
    }
    candidates = [matchedReport]
  }

  const specifiesItem =
    selection.analysisTime !== undefined ||
    selection.taskRunId !== undefined ||
    selection.reportId !== undefined

  if (!specifiesItem) {
    const report = matchedReport ?? reports[0]
    if (!report) {
      return { status: 'missing', requested: selection, hasCurrent: false }
    }
    return { status: 'found', report, item: defaultReportItem(report) }
  }

  for (const report of candidates) {
    const item = report.items.find((i) => matchesItem(i, selection))
    if (item) {
      return { status: 'found', report, item }
    }
  }

  return {
    status: 'missing',
    report: matchedReport,
    requested: selection,
    hasCurrent: candidates.some((r) => r.items.length > 0),
  }
}
