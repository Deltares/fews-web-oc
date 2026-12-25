import { formatDisplayDateOrText } from '@/lib/date/formatDisplayDate'
import type { Report } from '@deltares/fews-pi-requests'

export function reportName(report: Report): string {
  return report.moduleInstanceName ?? report.moduleInstanceId
}

/** With the time zone; a time that is not a date is shown as it is */
export function formatAnalysisTime(time: string): string {
  return formatDisplayDateOrText(time, 'dateTimeZone')
}
