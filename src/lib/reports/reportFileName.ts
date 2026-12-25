import type { ReportItem } from '@deltares/fews-pi-requests'

const MIME_TYPE_EXTENSIONS: Record<string, string> = {
  'application/pdf': 'pdf',
  'text/plain': 'txt',
  'text/csv': 'csv',
  'application/xml': 'xml',
  'text/xml': 'xml',
  'application/json': 'json',
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/svg+xml': 'svg',
}

export function buildReportFileName(
  item: Pick<ReportItem, 'timeZero' | 'moduleInstanceId'>,
  mimeType?: string,
): string {
  const type = mimeType?.split(';')[0]?.trim().toLowerCase()
  // Reports are HTML unless FEWS says otherwise
  const extension = MIME_TYPE_EXTENSIONS[type ?? ''] ?? 'html'
  return `${item.timeZero}-${item.moduleInstanceId}.${extension}`
}
