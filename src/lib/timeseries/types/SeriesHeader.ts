import { TimeStep } from '@deltares/fews-pi-requests'

export interface SeriesHeader {
  name?: string
  location?: string
  parameter?: string
  source?: string
  unit?: string
  timeStep?: TimeStep
  version?: string
  timeZone?: string
  /** T0 of the run that made the series; also set for some hindcast series */
  forecastDate?: Date
  /** Task runs of the response the series came with */
  taskRunIds?: string[]
}
