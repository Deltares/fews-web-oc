import type { CrossingLevel } from './model'

export interface WarningLevel extends CrossingLevel {
  /**
   * The locations of which this is the highest level that is crossed; for
   * severity 0 the count of FEWS. Absent when there is no count.
   */
  locationCount?: number
}
