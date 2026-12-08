import type { Header, TimeStep } from '@deltares/fews-pi-requests'

export interface SeriesHeader {
  name?: string
  location?: string
  parameter?: string
  source?: string
  unit?: string
  timeStep?: TimeStep
  thresholds?: Header['thresholds']
  version?: string
  timeZone?: string
}
