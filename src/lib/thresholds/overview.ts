import type { Crossing, NodeThresholds } from './model'
import type { WarningLevel } from './types'
import type { ColumnItem } from '@/components/general/ColumnItem'

/**
 * What FEWS says about the thresholds of one node:
 *
 * - `levels`: it sent the levels or crossings of the node itself;
 * - `nothing`: it answered without the node, which has locations of its own, so
 *   no level is crossed there;
 * - `noLevels`: it sends nothing about the locations of this node itself, so
 *   there is no number to show, also not zero;
 * - `unknown`: it answered with other nodes only, as it does for a node it does
 *   not know.
 */
export type NodeThresholdsKind = 'levels' | 'nothing' | 'noLevels' | 'unknown'

export function nodeThresholdsKind(
  data: Pick<NodeThresholds, 'hasLevels'> | undefined,
  hasOwnLocations: boolean,
  answersOtherNodes = false,
): NodeThresholdsKind {
  if (!data && answersOtherNodes) return 'unknown'
  if (!data) return hasOwnLocations ? 'nothing' : 'noLevels'
  // A node that only has a count has its crossings in the nodes below
  return data.hasLevels ? 'levels' : 'noLevels'
}

function peakTime(crossing: Crossing): number | undefined {
  const time = Date.parse(crossing.maxValueTime ?? '')
  return Number.isNaN(time) ? undefined : time
}

/**
 * The one order of levels: highest severity first and, of equal severity, the
 * one FEWS lists first. `order` holds the level ids as FEWS lists them.
 */
export function compareLevels(order: readonly string[] = []) {
  const rank = (id: string) => {
    const index = order.indexOf(id)
    return index < 0 ? order.length : index
  }
  return (a: Crossing, b: Crossing) =>
    b.severity - a.severity ||
    rank(a.levelId) - rank(b.levelId) ||
    String(a.levelId).localeCompare(String(b.levelId))
}

/**
 * Highest level first. Within a level the peaks that are ahead, soonest first,
 * then those that have passed, latest first, then those without a time.
 */
export function compareCrossings(now: number, order?: readonly string[]) {
  const rank = (time: number | undefined) => {
    if (time === undefined) return [2, 0]
    return time >= now ? [0, time] : [1, -time]
  }
  const compare = compareLevels(order)
  return (a: Crossing, b: Crossing) => {
    const [aGroup, aTime] = rank(peakTime(a))
    const [bGroup, bTime] = rank(peakTime(b))
    return compare(a, b) || aGroup - bGroup || aTime - bTime
  }
}

/** The crossings per location, both in the order of `compareCrossings` */
export function groupByLocation<T extends Crossing>(
  crossings: T[],
  now: number,
  order?: readonly string[],
): T[][] {
  const compare = compareCrossings(now, order)
  const groups = new Map<string, T[]>()
  for (const crossing of [...crossings].sort(compare)) {
    const group = groups.get(crossing.locationId)
    if (group) group.push(crossing)
    else groups.set(crossing.locationId, [crossing])
  }
  return [...groups.values()]
}

/** Each location once, with its crossing of the highest level above zero */
export function highestCrossings<T extends Crossing>(
  crossings: T[],
  order?: readonly string[],
): T[] {
  const compare = compareLevels(order)
  const highest = new Map<string, T>()
  for (const crossing of crossings) {
    if (crossing.severity <= 0) continue
    const other = highest.get(crossing.locationId)
    if (!other || compare(crossing, other) < 0) {
      highest.set(crossing.locationId, crossing)
    }
  }
  return [...highest.values()]
}

/** The levels of a node with their counts, highest first */
export function toWarningLevels(
  thresholds: Pick<NodeThresholds, 'levels' | 'crossings'> | undefined,
): WarningLevel[] {
  const highest = highestCrossings(
    thresholds?.crossings ?? [],
    thresholds?.levels.map((level) => level.id),
  )
  const countFor = (id: string) =>
    highest.filter((crossing) => crossing.levelId === id).length

  const levels: WarningLevel[] = (thresholds?.levels ?? []).map((level) => {
    // For warning levels with severity 0 we have no crossings
    if (level.severity > 0) {
      return { ...level, locationCount: countFor(level.id) }
    }
    const aggregated = level.aggregatedCount ?? -1
    return {
      ...level,
      locationCount: aggregated >= 0 ? aggregated : undefined,
    }
  })

  // Levels that are crossed but not listed, so the levels add up to the total
  for (const crossing of highest) {
    const id = crossing.levelId
    if (levels.some((level) => level.id === id)) continue
    levels.push({
      id,
      name: crossing.levelName ?? '',
      severity: crossing.severity,
      icon: crossing.icon || undefined,
      locationCount: countFor(id),
    })
  }

  return levels.sort((a, b) => b.severity - a.severity)
}

/** What a row has more than the crossing it shows */
export function extraCrossings(
  crossings: Crossing[],
): { kind: 'parameter' | 'crossing'; count: number } | undefined {
  if (crossings.length < 2) return undefined
  const parameters = new Set(crossings.map((crossing) => crossing.parameterId))
  return parameters.size > 1
    ? { kind: 'parameter', count: parameters.size - 1 }
    : { kind: 'crossing', count: crossings.length - 1 }
}

export interface PeakDistance {
  ahead: boolean
  value: number
  unit: 'min' | 'h' | 'd'
}

/** How far the peak is from now, in its largest whole unit */
export function peakDistance(
  time: string | undefined,
  now: number,
): PeakDistance | undefined {
  const at = Date.parse(time ?? '')
  if (Number.isNaN(at)) return undefined
  const ahead = at >= now
  const minutes = Math.floor(Math.abs(at - now) / 60_000)
  if (minutes < 60) return { ahead, value: minutes, unit: 'min' }
  const hours = Math.floor(minutes / 60)
  if (hours < 48) return { ahead, value: hours, unit: 'h' }
  return { ahead, value: Math.floor(hours / 24), unit: 'd' }
}

export interface CrossingNode {
  value: string
  label: string
  /** The count FEWS sends for this node; absent when it sends none */
  count?: number
  /** Whether the node has a page of its own to go to */
  opens: boolean
  children?: CrossingNode[]
}

/**
 * The part of the menu that has crossings: the nodes with a count and the nodes
 * above them. `unlisted` counts the nodes with a count that are not in the menu.
 */
export function crossingNodeTree(
  items: ColumnItem[],
  counts: ReadonlyMap<string, number>,
  canOpen: (id: string) => boolean,
): { nodes: CrossingNode[]; unlisted: number } {
  const listed = new Set<string>()

  function prune(list: ColumnItem[]): CrossingNode[] {
    return list.flatMap((item) => {
      const children = prune(item.children ?? [])
      const count = counts.get(item.id)
      if (count !== undefined) listed.add(item.id)
      if (count === undefined && !children.length) return []
      return {
        value: item.id,
        label: item.name,
        count,
        opens: item.to !== undefined && canOpen(item.id),
        children: children.length ? children : undefined,
      }
    })
  }

  const nodes = prune(items)
  return { nodes, unlisted: counts.size - listed.size }
}
