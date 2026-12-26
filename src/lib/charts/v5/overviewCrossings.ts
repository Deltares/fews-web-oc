import type { TopologyThresholdNode } from '@deltares/fews-pi-requests'

/** The highest value of a crossing in the overview of the thresholds */
export interface OverviewPeak {
  id: string
  locationId: string
  parameterId: string
  /** Of the level that is crossed: a higher one goes first */
  severity: number
  value: number
  /** In milliseconds */
  time: number
}

/**
 * The peaks of the answer for a node, the highest level first. FEWS can send a
 * crossing more than once, and those of severity 0 are no crossings. Only this
 * knows the answer of `/topology/thresholds`; the charts use the model above.
 */
export function getOverviewPeaks(
  node: TopologyThresholdNode | undefined,
): OverviewPeak[] {
  const peaks = new Map<string, OverviewPeak>()
  for (const crossing of node?.levelThresholdCrossings ?? []) {
    const { locationId, parameterId, severity, maxValue, maxValueTime } =
      crossing
    const time = Date.parse(maxValueTime ?? '')
    if (severity <= 0 || maxValue === undefined || Number.isNaN(time)) continue
    const id = JSON.stringify([locationId, parameterId, maxValue, time])
    const other = peaks.get(id)
    peaks.set(id, {
      id,
      locationId,
      parameterId,
      severity: Math.max(severity, other?.severity ?? 0),
      value: Number(maxValue),
      time,
    })
  }
  return [...peaks.values()].sort((a, b) => b.severity - a.severity)
}
