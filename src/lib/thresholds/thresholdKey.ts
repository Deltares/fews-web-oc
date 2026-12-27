/**
 * What the map says about its threshold icons: the levels that are crossed,
 * with the icons they have on this map.
 */
import type { Location } from '@deltares/fews-pi-requests'
import { getLocationCategory } from '@/lib/map/locations'
import type { Crossing, NodeThresholds } from './model'
import { compareLevels, highestCrossings } from './overview'
import type { WarningLevel } from './types'

type LocationFeature = GeoJSON.Feature<GeoJSON.Geometry, Location>

/** An icon of a level, and the kinds of locations that have it on the map */
export interface LevelMark {
  /** Address of the icon; absent when locations keep their own icon */
  icon?: string
  kindIds: string[]
}

export interface ThresholdKeyLevel {
  id: string
  /** Empty when FEWS gave no name */
  name: string
  severity: number
  /** Absent when it is not known */
  count?: number
  isCrossed: boolean
  /** The overview has it too, so it can be selected there */
  isListed: boolean
  /** At least one, the one of most locations first */
  marks: LevelMark[]
}

export interface ThresholdKey {
  /** Highest first, also those that are not crossed */
  levels: ThresholdKeyLevel[]
  /** Whether a level can be selected here, as in the overview */
  canSelect: boolean
  /** The answer that has the names and counts is still to come */
  isLoading: boolean
  /** The crossings behind these levels, as far as FEWS sent them */
  crossings: Crossing[]
  /** The level ids as FEWS lists them */
  levelOrder: string[]
  /** Since when they are not updated, as the last refresh failed */
  staleSince?: Date
}

/** What the answer about the node of the map says */
export interface KeySource {
  levels: WarningLevel[]
  crossings: NodeThresholds['crossings']
  levelOrder: string[]
  /** FEWS said which locations cross a level, so the counts are right */
  hasCounts: boolean
}

/** An icon with its kinds and the number of locations that have it */
interface MapIcon {
  kinds: Set<string>
  amount: number
}

/** The levels as FEWS lists them, whether or not they are on the map */
function listedLevels(source: KeySource): ThresholdKeyLevel[] {
  return source.levels.map(({ id, name, severity, icon, locationCount }) => {
    // FEWS counts severity 0 itself
    const count = source.hasCounts || severity <= 0 ? locationCount : undefined
    return {
      id,
      name,
      severity,
      count,
      isCrossed: severity > 0 && (count ?? 0) > 0,
      isListed: true,
      marks: [{ icon: icon || undefined, kindIds: [] }],
    }
  })
}

/**
 * The levels of a map. A level that is on the map is in the key, also when the
 * overview has no answer or does not list the location.
 */
export function getKeyLevels(
  features: LocationFeature[],
  source: KeySource | undefined,
  iconUrl: (name: string) => string,
): ThresholdKeyLevel[] {
  const highest = new Map(
    highestCrossings(source?.crossings ?? [], source?.levelOrder).map((c) => [
      c.locationId,
      c,
    ]),
  )
  const levels = new Map(
    (source ? listedLevels(source) : []).map((level) => [level.id, level]),
  )

  const icons = new Map<string, Map<string, MapIcon>>()
  for (const feature of features) {
    const {
      locationId,
      thresholdSeverity: severity = 0,
      thresholdIconName,
    } = feature.properties
    if (severity <= 0) continue
    const icon = thresholdIconName ? iconUrl(thresholdIconName) : ''
    const crossing = highest.get(locationId)
    const id = findLevel(source?.levels ?? [], severity, icon, crossing)
    markCrossed(levels, id, severity)
    const ofLevel = icons.get(id) ?? new Map<string, MapIcon>()
    icons.set(id, ofLevel)
    const mark = ofLevel.get(icon) ?? { kinds: new Set(), amount: 0 }
    ofLevel.set(icon, mark)
    mark.kinds.add(getLocationCategory(feature))
    mark.amount += 1
  }
  for (const [id, ofLevel] of icons) levels.get(id)!.marks = toMarks(ofLevel)

  const compare = compareLevels(source?.levelOrder)
  const toCrossing = ({ id, severity }: ThresholdKeyLevel) =>
    ({ levelId: id, severity }) as NodeThresholds['crossings'][number]
  return [...levels.values()].sort((a, b) =>
    compare(toCrossing(a), toCrossing(b)),
  )
}

function markCrossed(
  levels: Map<string, ThresholdKeyLevel>,
  id: string,
  severity: number,
): void {
  const level = levels.get(id)
  if (!level) {
    levels.set(id, {
      id,
      name: '',
      severity,
      isCrossed: true,
      isListed: false,
      marks: [],
    })
    return
  }
  level.isCrossed = true
  // The overview has not counted this one
  if (level.count === 0) level.count = undefined
}

function toMarks(icons: Map<string, MapIcon>): LevelMark[] {
  return [...icons]
    .sort(([, a], [, b]) => b.amount - a.amount)
    .map(([icon, { kinds }]) => ({
      icon: icon || undefined,
      kindIds: [...kinds],
    }))
}

/**
 * The level of a location on the map. Of levels with the same severity it is
 * the one with its icon: the map and the overview need not pick the same.
 */
function findLevel(
  levels: WarningLevel[],
  severity: number,
  icon: string,
  crossing: Crossing | undefined,
): string {
  const same = levels.filter((level) => level.severity === severity)
  const own = crossing?.severity === severity ? crossing : undefined
  if (own?.icon === icon) return own.levelId
  const level =
    same.find((level) => level.icon === icon) ??
    (same.length === 1 ? same[0] : undefined)
  return own && !level ? own.levelId : (level?.id ?? `severity-${severity}`)
}
