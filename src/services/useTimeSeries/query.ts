import type { PiTimeSeriesQueryOptions } from '@deltares/fews-web-oc-composables'
import type { TimeWindow } from '@/lib/TimeControl/requestWindow'

/** The period and resolution to ask, which can be more than what is shown */
export interface TimeSeriesQuery extends PiTimeSeriesQueryOptions {
  /** Values outside of this period are left out of the series */
  shownPeriod?: TimeWindow
  /**
   * Identifies the period that was chosen. Without it each other period is
   * another choice; with it a period can move and be the same choice.
   */
  periodKey?: string
}

/** Changes when something else is asked, not when only the shown part moves */
export function toRequestKey(query: TimeSeriesQuery | undefined): string {
  return JSON.stringify({
    ...query,
    shownPeriod: undefined,
    periodKey: undefined,
  })
}
