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

/** Which locations remain visible for the selected warning levels. */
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

export function isLocationVisibleAtZoom(
  location: Location,
  zoom: number,
  minZoom: LocationsLayerZoomSettings,
  maxZoom: LocationsLayerZoomSettings,
): boolean {
  const effectiveMinZoom = getEffectiveZoomLevel(location, minZoom)
  const effectiveMaxZoom = getEffectiveZoomLevel(location, maxZoom)
  return zoom >= effectiveMinZoom && zoom <= effectiveMaxZoom
}

/**
 * Layer filter that hides locations without changing the source data, so the
 * geometry does not have to be sent to the worker again. It has to give the same
 * result as `createLocationVisibility`.
 *
 * Only a category that is switched off hides: one that has not been seen is
 * visible, whether or not the locations control is there to list it.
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
    conditions.push([
      'in',
      ['get', 'locationId'],
      ['literal', [...thresholdFilter.locationIds]],
    ])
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

export interface LocationWithIconLabel extends Location {
  iconLabel?: string
}

export function getLocationGroupName(location: {
  iconLabel?: string
  iconName?: string
}): string | undefined {
  return location.iconLabel ?? location.iconName
}

export function getLocationCategory(
  feature: Feature<Geometry, LocationWithIconLabel>,
): string {
  const isPoint = isPointGeometry(feature.geometry)
  if (!isPoint) {
    const groupName = JSON.stringify(
      getLocationGroupName(feature.properties) ?? null,
    )
    return `__non_point_location_group__:${groupName}`
  }
  const activeIcon =
    feature.properties.thresholdIconName || feature.properties.iconName
  return `${getLocationGroupName(feature.properties)}-${activeIcon}`
}
