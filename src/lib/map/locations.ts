import type {
  Location,
  LocationsLayerZoomSettings,
} from '@deltares/fews-pi-requests'
import type { Feature, FeatureCollection, Geometry } from 'geojson'
import type { ExpressionSpecification } from 'maplibre-gl'
import { mapIds } from './ids'

export interface ExtendedLocation extends Location {
  locationName: string | undefined
  webocIcon: string | undefined
  sortKey: number
  invertedSortKey: number
  isNonPointLocation?: boolean
  locationCategory: string
}

export interface LocationWithIconLabel extends Location {
  iconLabel?: string
}

/** The locations of the selected warning levels. */
export interface LocationThresholdFilter {
  locationIds: string[]
}

export const locationLayerIds = Object.values(mapIds.location.layer)

export const clickableLocationLayerIds = [
  mapIds.location.layer.circle,
  mapIds.location.layer.symbol,
  mapIds.location.layer.childSymbol,
  mapIds.location.layer.line,
  mapIds.location.layer.fill,
]

export function addPropertiesToLocationGeojson(
  geojson: FeatureCollection<Geometry, Location>,
): FeatureCollection<Geometry, ExtendedLocation> {
  const features = geojson.features.map((feature) => {
    // An empty name is not an icon
    const iconName =
      feature.properties.thresholdIconName || feature.properties.iconName

    return {
      ...feature,
      properties: {
        ...feature.properties,
        locationName: feature.properties.locationName,
        ...(iconName === undefined ? {} : { iconName }),
        webocIcon: getIconName(feature),
        sortKey: getSortKey(feature),
        invertedSortKey: getInvertedSortKey(feature),
        isNonPointLocation: isNonPointGeometry(feature.geometry),
        locationCategory: getLocationCategory(feature),
      },
    }
  })

  return {
    ...geojson,
    features,
  }
}

function getEffectiveZoomLevel(
  location: Location,
  zoomSetting: LocationsLayerZoomSettings,
): number {
  const attributeId = zoomSetting.levelLocationAttribute
  if (attributeId) {
    const attribute = location.attributes?.find((a) => a.id === attributeId)
    const level = Number(attribute?.value)
    if (attribute?.value !== undefined && !Number.isNaN(level)) {
      return level
    }
  }
  return zoomSetting.level
}

export function getZoomRange(
  location: Location,
  settings: {
    minZoom: LocationsLayerZoomSettings
    maxZoom: LocationsLayerZoomSettings
  },
): { minZoom: number; maxZoom: number } {
  return {
    minZoom: getEffectiveZoomLevel(location, settings.minZoom),
    maxZoom: getEffectiveZoomLevel(location, settings.maxZoom),
  }
}

export function isLocationVisibleAtZoom(
  location: Location,
  zoom: number,
  minZoom: LocationsLayerZoomSettings,
  maxZoom: LocationsLayerZoomSettings,
): boolean {
  const range = getZoomRange(location, { minZoom, maxZoom })
  return zoom >= range.minZoom && zoom <= range.maxZoom
}

/** Looks an id up at once, where `in` compares it with each of thousands */
function hasIdOf(locationIds: string[]): ExpressionSpecification {
  if (locationIds.length === 0) return ['literal', false]
  return [
    'match',
    ['get', 'locationId'],
    [...new Set(locationIds)],
    true,
    false,
  ]
}

const severity: ExpressionSpecification = [
  'to-number',
  ['get', 'thresholdSeverity'],
  0,
]
const isCrossing: ExpressionSpecification = ['>', severity, 0]

type Value = string | number | ExpressionSpecification

/**
 * A layer property that sets the locations of the selected levels apart. Of the
 * others, those with a crossing have a value of their own. Without
 * `emphasizedIds` no level is selected, and each location has the first value.
 */
export function byEmphasis<T extends Value>(
  emphasizedIds: string[] | undefined,
  emphasized: T,
  crossing: T,
  other: T,
): T | ExpressionSpecification {
  if (!emphasizedIds) return emphasized
  return [
    'case',
    hasIdOf(emphasizedIds),
    emphasized,
    isCrossing,
    crossing,
    other,
  ] as ExpressionSpecification
}

/** The opacity of locations while others are set apart */
export const locationOpacity = (
  emphasizedIds: string[] | undefined,
  other = 0.3,
) => byEmphasis(emphasizedIds, 1, 0.5, other)

/**
 * That of icons. Where these overlap it adds up, and on a light map they are
 * often black, so there it is lower.
 */
export const iconOpacity = (
  emphasizedIds: string[] | undefined,
  isDark: boolean,
) => locationOpacity(emphasizedIds, isDark ? 0.3 : 0.2)

/** More than the highest sort key, so that the matches come after all others */
const ABOVE_ALL = 1e9

/** Of icons that overlap: the last one is drawn on top */
export const drawOrder = (
  emphasizedIds: string[] | undefined,
): ExpressionSpecification =>
  emphasizedIds
    ? ['+', ['get', 'sortKey'], byEmphasis(emphasizedIds, ABOVE_ALL, 0, 0)]
    : ['get', 'sortKey']

/**
 * Of icons that do not overlap: the first one gets the place. That is always
 * the highest crossing, also when it is not of a selected level: the label of
 * the map does not know about an icon that has no room.
 */
export const placementOrder = (
  emphasizedIds: string[] | undefined,
): ExpressionSpecification => [
  '-',
  0,
  [
    '+',
    // Above all sort keys and matches
    ['*', ['max', severity, 0], 2 * ABOVE_ALL],
    drawOrder(emphasizedIds),
  ],
]

/** Whether a location is one that is set apart; each one without a level */
export function isEmphasized(
  emphasizedIds: string[] | undefined,
): ExpressionSpecification {
  return emphasizedIds ? hasIdOf(emphasizedIds) : ['literal', true]
}

/**
 * The locations to mark: they cross a selected level, but have no icon of that
 * level to tell it by.
 */
export function needsMark(emphasizedIds: string[]): ExpressionSpecification {
  return [
    'all',
    hasIdOf(emphasizedIds),
    isCrossing,
    ['==', ['to-string', ['get', 'thresholdIconName']], ''],
  ]
}

/**
 * Layer filter that hides locations without changing the source data, so the
 * geometry does not have to be sent to the worker again. It has to give the same
 * result as `createLocationVisibility`.
 *
 * Only a category that is switched off hides: one that has not been seen is
 * visible, whether or not the locations control is there to list it.
 *
 * The `thresholdFilter` is only for a map that hides the other locations; one
 * that dims them has none here, see `byEmphasis`.
 *
 * `keptLocationIds` are drawn whatever the filters say: the selected locations
 * that a filter would hide. With `showLocations` off they are the only ones.
 */
export function getLocationVisibilityFilter(
  hiddenCategories: string[],
  thresholdFilter: LocationThresholdFilter | undefined,
  keptLocationIds: string[] = [],
  showLocations = true,
): ExpressionSpecification {
  const kept: ExpressionSpecification = [
    'in',
    ['get', 'locationId'],
    ['literal', [...keptLocationIds]],
  ]
  if (!showLocations) return ['all', kept]

  const conditions: ExpressionSpecification[] = []
  if (hiddenCategories.length > 0) {
    conditions.push([
      '!',
      ['in', ['get', 'locationCategory'], ['literal', [...hiddenCategories]]],
    ])
  }
  if (thresholdFilter) {
    conditions.push(hasIdOf(thresholdFilter.locationIds))
  }
  const passes: ExpressionSpecification = ['all', ...conditions]
  return keptLocationIds.length > 0 && conditions.length > 0
    ? ['any', kept, passes]
    : passes
}

/** Whether a location passes the filters of the map */
export function createLocationVisibility(
  hiddenCategories: string[],
  thresholdFilter: LocationThresholdFilter | undefined,
): (location: ExtendedLocation) => boolean {
  const hidden = new Set(hiddenCategories)
  const ofLevels = thresholdFilter && new Set(thresholdFilter.locationIds)
  return (location) =>
    !hidden.has(location.locationCategory) &&
    (!ofLevels || ofLevels.has(location.locationId))
}

function getIconName({ properties }: Feature<Geometry, Location>) {
  const iconName = properties.thresholdIconName || properties.iconName
  if (
    properties.hasDataInViewPeriod === false &&
    properties.hasDataOutsideViewPeriod === true
  ) {
    return `${iconName}-has-outside-data`
  }
  if (
    properties.hasDataInViewPeriod === false &&
    properties.hasDataOutsideViewPeriod === false
  ) {
    return `${iconName}-has-no-data`
  }
  return iconName
}

function getSortKey({ properties }: Feature<Geometry, Location>): number {
  const severityOffset = properties.thresholdSeverity
    ? properties.thresholdSeverity * 10
    : 0
  let offset = 0
  if (properties.hasDataInViewPeriod === true) {
    offset = 2
  } else if (properties.hasDataOutsideViewPeriod === true) {
    offset = 1
  }
  return severityOffset + offset
}

function getInvertedSortKey(feature: Feature<Geometry, Location>): number {
  return Number.MAX_SAFE_INTEGER - getSortKey(feature)
}

export function getLocationWithChilds(
  locationId: string,
  rootToDescendantsMap: Map<string, Location[]>,
): string[] {
  if (!rootToDescendantsMap.has(locationId)) {
    return [locationId]
  }
  const childLocations = rootToDescendantsMap.get(locationId) ?? []
  return [
    locationId,
    ...childLocations.flatMap((loc) =>
      getLocationWithChilds(loc.locationId, rootToDescendantsMap),
    ),
  ]
}

export function shouldBehaveLikeChildFilter(
  isChild: boolean | undefined,
  selectedLocationIds: string[],
): ExpressionSpecification {
  const selected: ExpressionSpecification = [
    'in',
    ['get', 'locationId'],
    ['literal', [...selectedLocationIds]],
  ]
  return isChild
    ? // Child: has parentLocationId AND not selected
      ['all', ['has', 'parentLocationId'], ['!', selected]]
    : // Parent: no parentLocationId OR selected
      ['any', ['!', ['has', 'parentLocationId']], selected]
}

export function isNonPointGeometry(geometry: Geometry | undefined): boolean {
  return (
    geometry?.type === 'Polygon' ||
    geometry?.type === 'MultiPolygon' ||
    geometry?.type === 'LineString' ||
    geometry?.type === 'MultiLineString' ||
    geometry?.type === 'GeometryCollection'
  )
}

export function isPointGeometry(geometry: Geometry | undefined): boolean {
  return geometry?.type === 'Point' || geometry?.type === 'MultiPoint'
}

export function getLocationGroupName(location: {
  iconLabel?: string
  iconName?: string
}): string | undefined {
  return location.iconLabel ?? location.iconName
}

/**
 * The kind of a location: its group, and whether it is a point. The level it
 * crosses is no part of it, so a kind that is switched off stays off.
 */
export function getLocationCategory(
  feature: Feature<Geometry, LocationWithIconLabel>,
): string {
  const type = isPointGeometry(feature.geometry) ? 'point' : 'non_point'
  const groupName = getLocationGroupName(feature.properties) ?? null
  return `__${type}_location_group__:${JSON.stringify(groupName)}`
}
