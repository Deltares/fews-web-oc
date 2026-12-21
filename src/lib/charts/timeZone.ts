import { getDisplayTimeZone } from '@/lib/date/timeZone'

/**
 * The time zone of time axes: the display time zone, or the browser's time
 * zone, which is also the default of the charts library.
 */
export function getAxisTimeZone(): string {
  return (
    getDisplayTimeZone() ?? Intl.DateTimeFormat().resolvedOptions().timeZone
  )
}
