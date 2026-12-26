/**
 * What the map takes from the thresholds overview. The locations request gives
 * each location the icon and severity of one moment; the overview is asked
 * again with the system time.
 */
import type { Location } from '@deltares/fews-pi-requests'
import type { Crossing } from './model'
import { highestCrossings } from './overview'

type LocationFeature = GeoJSON.Feature<GeoJSON.Geometry, Location>

/**
 * Whether each location with a crossing in the overview is one of the map. When
 * not, the two answers of FEWS do not name their locations the same, and a
 * location the overview does not list may still have a crossing.
 */
export function isOverviewComplete(
  features: LocationFeature[],
  crossings: Crossing[],
): boolean {
  const onMap = new Set(features.map((f) => f.properties.locationId))
  return crossings.every(
    (crossing) => crossing.severity <= 0 || onMap.has(crossing.locationId),
  )
}

/** A string that only changes when other levels are crossed */
export function crossingsSignature(crossings: Crossing[]): string {
  return crossings
    .map((c) => JSON.stringify([c.locationId, c.levelId, c.severity]))
    .sort((a, b) => a.localeCompare(b))
    .join()
}

export interface OverviewState {
  /** FEWS sent the crossings of the node, so none is missing from them */
  knowsCrossings: boolean
  /** Each location with a crossing is one of the map */
  isEachOnMap: boolean
  /** The locations are all there: not loading, and no request failed */
  isLocationsComplete: boolean
}

/**
 * Whether the overview can say that a location it does not list has no
 * crossing. A location it does list follows it.
 */
export function overviewClearsOthers(state: OverviewState): boolean {
  return state.knowsCrossings && state.isEachOnMap && state.isLocationsComplete
}

/**
 * The features with the icon and severity of their highest crossing. With
 * `clearOthers` a location the overview does not list loses its crossing;
 * without it such a location stays as it is in `last`, the features decided
 * before from the same answer. A feature that does not change stays the same
 * object, and so does the list.
 *
 * `isNewer` says that a location was answered after an overview that could not
 * be refreshed since. Such an overview can only add to it: the location keeps
 * the higher of the two severities.
 */
export function applyCrossingsToFeatures(
  features: LocationFeature[],
  crossings: Crossing[],
  clearOthers: boolean,
  order?: readonly string[],
  last: LocationFeature[] = features,
  isNewer: (locationId: string) => boolean = () => false,
): LocationFeature[] {
  const highest = new Map(
    highestCrossings(crossings, order).map((c) => [c.locationId, c]),
  )
  const listed = new Set(crossings.map((c) => c.locationId))
  let changed = false
  const result = features.map((feature, index) => {
    const { thresholdSeverity, thresholdIconName, ...rest } = feature.properties
    const crossing = highest.get(rest.locationId)
    if (
      isNewer(rest.locationId) &&
      (crossing?.severity ?? 0) <= (thresholdSeverity ?? 0)
    ) {
      return feature
    }
    if (!clearOthers && !listed.has(rest.locationId)) {
      changed ||= last[index] !== feature
      return last[index]
    }
    // A location without a threshold and one that does not cross are the same
    // to FEWS, so only a crossing is taken away
    if (!crossing && (thresholdSeverity ?? 0) <= 0) return feature
    // A level without an icon keeps the icon of the location
    const iconName = crossing?.iconName || undefined
    const severity = crossing?.severity
    if (
      severity === thresholdSeverity &&
      iconName === (thresholdIconName || undefined)
    ) {
      return feature
    }
    changed = true
    return {
      ...feature,
      properties: {
        ...rest,
        ...(severity === undefined ? {} : { thresholdSeverity: severity }),
        ...(iconName === undefined ? {} : { thresholdIconName: iconName }),
      },
    }
  })
  return changed ? result : features
}

/**
 * The locations of the selected levels, from the features as the map has them.
 * For a location the overview lists, its level ids say which it crosses; for
 * one it does not list, only the severity of the feature can. So can it for a
 * feature that is higher than the overview lists. A selected level
 * of severity 0 adds the locations without a crossing. FEWS does not say which
 * locations it counts for such a level, so they need not be the same.
 */
export function locationsOfLevels(
  features: LocationFeature[],
  crossings: Crossing[],
  levels: { id: string; severity: number }[],
): string[] {
  const ids = new Set(levels.map((level) => level.id))
  const severities = new Set(levels.map((level) => level.severity))
  const listed = new Map<string, { isSelected: boolean; severity: number }>()
  for (const { locationId, levelId, severity } of crossings) {
    const location = listed.get(locationId)
    listed.set(locationId, {
      isSelected: !!location?.isSelected || ids.has(levelId),
      severity: Math.max(location?.severity ?? 0, severity),
    })
  }
  const isShown = ({ locationId, thresholdSeverity = 0 }: Location) => {
    const location = listed.get(locationId)
    if (location && thresholdSeverity <= location.severity) {
      return location.isSelected || (!location.severity && severities.has(0))
    }
    if (location?.isSelected) return true
    return severities.has(Math.max(thresholdSeverity, 0))
  }
  return features.flatMap(({ properties }) =>
    isShown(properties) ? [properties.locationId] : [],
  )
}
