/** What the map tells about one location: its level and when that peaks */
import type { Location } from '@deltares/fews-pi-requests'
import type { Crossing } from '@/lib/thresholds/model'
import { extraCrossings, groupByLocation } from '@/lib/thresholds/overview'
import type { ThresholdKey } from '@/lib/thresholds/thresholdKey'

export interface LocationCard {
  name: string
  level?: { name: string; severity: number; icon?: string; color?: string }
  /** The crossing the level is of; absent when only the level is known */
  crossing?: Crossing
  /** What there is besides that crossing */
  extra?: ReturnType<typeof extraCrossings>
}

/** The crossings above zero of each location, the one to show first */
export function groupCrossings(
  { crossings = [], levelOrder }: Partial<ThresholdKey>,
  now: number,
): Map<string, Crossing[]> {
  const above = crossings.filter(({ severity }) => severity > 0)
  return new Map(
    groupByLocation(above, now, levelOrder).map((group) => [
      group[0].locationId,
      group,
    ]),
  )
}

export function getLocationCard(
  location: Location,
  crossings: Crossing[] = [],
  levels: ThresholdKey['levels'] = [],
): LocationCard {
  const name =
    location.locationName || location.shortName || location.locationId
  const [crossing] = crossings
  const severity = location.thresholdSeverity ?? 0
  // The icon can be newer than the crossings. Then the peak is not that of
  // the level on the map.
  if (severity > (crossing?.severity ?? 0)) {
    const known = levels.filter((level) => level.severity === severity)
    const level = known.length === 1 ? known[0] : undefined
    return {
      name,
      level: { name: level?.name ?? '', severity, icon: level?.marks[0]?.icon },
    }
  }
  if (!crossing) return { name }
  return {
    name,
    level: {
      name: crossing.levelName ?? '',
      severity: crossing.severity,
      icon: crossing.icon || undefined,
      color: crossing.color,
    },
    crossing,
    extra: extraCrossings(crossings),
  }
}
