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
 * The highest level first. Within a level the peaks that are ahead, soonest
 * first, then those that have passed, latest first, as in the overview.
 */
function comparePeaks(now: number) {
  const isAhead = ({ time }: OverviewPeak) => time >= now
  return (a: OverviewPeak, b: OverviewPeak) =>
    b.severity - a.severity ||
    Number(isAhead(b)) - Number(isAhead(a)) ||
    (isAhead(a) ? a.time - b.time : b.time - a.time)
}

/**
 * The peaks of the answer for a node, in the order of the overview. FEWS can send a
 * crossing more than once, and those of severity 0 are no crossings. Only this
 * knows the answer of `/topology/thresholds`; the charts use the model above.
 */
export function getOverviewPeaks(
  node: TopologyThresholdNode | undefined,
  now: number,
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
  return [...peaks.values()].sort(comparePeaks(now))
}
