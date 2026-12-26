/**
 * The app's own model of threshold crossings. The response of
 * `topology/thresholds` is only read here, so that another endpoint only needs
 * another conversion.
 */
import type {
  LevelThresholdCrossings,
  TopologyThresholdNode,
} from '@deltares/fews-pi-requests'

export interface Crossing {
  locationId: string
  parameterId: string
  /** Also set when FEWS gives the crossing no level id */
  levelId: string
  levelName?: string
  severity: number
  /** Address of the icon of the level, empty without one */
  icon: string
  /** The same icon as FEWS names it, as in the locations request */
  iconName?: string
  color?: string
  /** The peak, not the start or end of the crossing */
  maxValue?: number
  maxValueTime?: string
}

export interface CrossingLevel {
  id: string
  name: string
  severity: number
  icon?: string
  /** The count FEWS adds up itself, the only one there is for severity 0 */
  aggregatedCount?: number
}

export interface NodeThresholds {
  id: string
  /** Whether FEWS sends levels or crossings for this node itself */
  hasLevels: boolean
  /** The number of locations with crossings that FEWS counts for the node */
  locationCount?: number
  levels: CrossingLevel[]
  crossings: Crossing[]
}

/** What FEWS says about one node in the request for all nodes */
export interface NodeCrossingCount {
  id: string
  count?: number
  icon?: string
}

type IconUrl = (resource: string) => string

/** The crossings without those that are equal in all fields to an earlier one */
export function uniqueCrossings<T extends object>(crossings: T[]): T[] {
  const seen = new Set<string>()
  return crossings.filter((crossing) => {
    const key = JSON.stringify(
      Object.entries(crossing).sort(([a], [b]) => a.localeCompare(b)),
    )
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

export function toNodeThresholds(
  node: TopologyThresholdNode,
  iconUrl: IconUrl,
): NodeThresholds {
  const levels: CrossingLevel[] = (node.levelThresholdWarningLevels ?? []).map(
    (level) => ({
      id: level.id,
      name: level.name,
      severity: level.severity,
      icon: level.icon ? iconUrl(level.icon) : undefined,
      aggregatedCount: node.aggregatedLevelThresholdWarningLevels?.find(
        (other) => other.id === level.id,
      )?.count,
    }),
  )

  const toCrossing = (raw: LevelThresholdCrossings): Crossing => {
    const level = levels.find((level) => level.id === raw.warningLevelId)
    return {
      locationId: raw.locationId,
      parameterId: raw.parameterId,
      levelId: raw.warningLevelId ?? `severity-${raw.severity}`,
      levelName: level?.name || raw.warningLevelName || undefined,
      severity: raw.severity,
      icon: raw.icon ? iconUrl(raw.icon) : (level?.icon ?? ''),
      iconName:
        raw.icon ||
        node.levelThresholdWarningLevels?.find((l) => l.id === level?.id)?.icon,
      color: raw.color,
      maxValue: raw.maxValue,
      maxValueTime: raw.maxValueTime,
    }
  }

  return {
    id: node.id,
    hasLevels: !!levels.length || node.levelThresholdCrossings !== undefined,
    locationCount: node.filterLocationsCount,
    levels,
    crossings: uniqueCrossings(node.levelThresholdCrossings ?? []).map(
      toCrossing,
    ),
  }
}

export function toNodeCrossingCounts(
  nodes: TopologyThresholdNode[],
): NodeCrossingCount[] {
  return nodes.map((node) => ({
    id: node.id,
    count: node.filterLocationsCount,
    icon: node.topologyLocationIcon,
  }))
}
