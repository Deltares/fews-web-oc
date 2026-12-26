import type { TimeSeriesThreshold, TimeStep } from '@deltares/fews-pi-requests'

export interface SeriesHeader {
  name?: string
  /** The name of the location, which others can have too */
  location?: string
  locationId?: string
  parameter?: string
  source?: string
  unit?: string
  timeStep?: TimeStep
  version?: string
  timeZone?: string
  /** T0 of the run that made the series; also set for some hindcast series */
  forecastDate?: Date
  /** Only when the request asks them */
  thresholds?: TimeSeriesThreshold[]
}
