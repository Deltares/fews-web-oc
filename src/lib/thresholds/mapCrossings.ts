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

/**
 * The features with the icon and severity of their highest crossing. With
 * `clearOthers` a location the overview does not list loses its crossing. A
 * feature that does not change stays the same object, and so does the list.
 */
export function applyCrossingsToFeatures(
  features: LocationFeature[],
  crossings: Crossing[],
  clearOthers: boolean,
  order?: readonly string[],
): LocationFeature[] {
  const highest = new Map(
    highestCrossings(crossings, order).map((c) => [c.locationId, c]),
  )
  let changed = false
  const result = features.map((feature) => {
    const { thresholdSeverity, thresholdIconName, ...rest } = feature.properties
    const crossing = highest.get(rest.locationId)
    // A location without a threshold and one that does not cross are the same
    // to FEWS, so only a crossing is taken away
    if (!crossing && !(clearOthers && (thresholdSeverity ?? 0) > 0)) {
      return feature
    }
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
 * The locations of the selected levels. Those that cross one, by level id:
 * severity is only compared for a location the overview does not list while it
 * is not complete. A selected level of severity 0 adds the locations without a
 * crossing. FEWS does not say which locations it counts for such a level, so
 * they need not be the same.
 */
export function locationsOfLevels(
  features: LocationFeature[],
  crossings: Crossing[],
  levels: { id: string; severity: number }[],
  overviewDecides: boolean,
): string[] {
  const ids = new Set(levels.map((level) => level.id))
  const severities = new Set(levels.map((level) => level.severity))
  const listed = new Map<string, { isSelected: boolean; crosses: boolean }>()
  for (const { locationId, levelId, severity } of crossings) {
    const location = listed.get(locationId)
    listed.set(locationId, {
      isSelected: !!location?.isSelected || ids.has(levelId),
      crosses: !!location?.crosses || severity > 0,
    })
  }
  const isShown = ({ locationId, thresholdSeverity = 0 }: Location) => {
    const location = listed.get(locationId)
    if (location?.isSelected) return true
    // What the locations request says, where the overview cannot say
    const crosses =
      location?.crosses ?? (!overviewDecides && thresholdSeverity > 0)
    if (!crosses) return severities.has(0)
    return !location && severities.has(thresholdSeverity)
  }
  return features.flatMap(({ properties }) =>
    isShown(properties) ? [properties.locationId] : [],
  )
}
