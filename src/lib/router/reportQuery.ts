import type { Report, ReportItem } from '@deltares/fews-pi-requests'
import type {
  LocationQuery,
  LocationQueryRaw,
  LocationQueryValue,
  RouteLocationNormalized,
  RouteLocationRaw,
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

/**
 * Navigation guard: the report query belongs to the page it was chosen on. Where
 * another page is opened with the query of the current one, it is dropped.
 */
export function dropCarriedReportQuery(
  to: RouteLocationNormalized,
  from: RouteLocationNormalized,
): RouteLocationRaw | undefined {
  if (to.path === from.path || !readReportQuery(from.query)) return
  const carried = REPORT_QUERY_KEYS.every(
    (key) =>
      firstQueryString(to.query[key]) === firstQueryString(from.query[key]),
  )
  if (!carried) return
  return { path: to.path, query: withoutReportQuery(to.query), hash: to.hash }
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
  const selection: ReportQuerySelection = {
    report: report.moduleInstanceId,
  }
  if (!item) return selection

  selection.analysisTime = item.timeZero
  const sameTimeItems = report.items.filter((i) => i.timeZero === item.timeZero)
  if (sameTimeItems.length > 1) {
    selection.taskRunId = item.taskRunId
    const sameTaskRunItems = sameTimeItems.filter(
      (i) => i.taskRunId === item.taskRunId,
    )
    if (sameTaskRunItems.length > 1) {
      selection.reportId = String(item.reportId)
    }
  }
  return selection
}

function matchesTimeZero(itemTimeZero: string, queryTime: string): boolean {
  if (itemTimeZero === queryTime) return true
  const itemTimestamp = Date.parse(itemTimeZero)
  const queryTimestamp = Date.parse(queryTime)
  return (
    Number.isFinite(itemTimestamp) &&
    Number.isFinite(queryTimestamp) &&
    itemTimestamp === queryTimestamp
  )
}

function matchesItem(
  item: ReportItem,
  selection: ReportQuerySelection,
): boolean {
  if (
    selection.analysisTime !== undefined &&
    !matchesTimeZero(item.timeZero, selection.analysisTime)
  ) {
    return false
  }
  if (
    selection.taskRunId !== undefined &&
    item.taskRunId !== selection.taskRunId
  ) {
    return false
  }
  if (
    selection.reportId !== undefined &&
    String(item.reportId) !== selection.reportId
  ) {
    return false
  }
  return true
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

  const hasCurrent = reports.some((r) => r.items.length > 0)
  let candidates: readonly Report[] = reports
  let matchedReport: Report | undefined

  if (selection.report !== undefined) {
    matchedReport = reports.find((r) => r.moduleInstanceId === selection.report)
    if (!matchedReport) {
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
      return { status: 'missing', requested: selection, hasCurrent }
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
    hasCurrent,
  }
}
