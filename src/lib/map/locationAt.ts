import type { Location } from '@deltares/fews-pi-requests'
import type { Feature, Geometry } from 'geojson'
import type { Map, MapGeoJSONFeature, PointLike } from 'maplibre-gl'
import { getGeometryBounds } from './extent'
import { clickableLocationLayerIds } from './locations'

/**
 * The locations that are drawn at a place of the map, the one that a click is
 * for first: points before the areas around them, and of the points one that
 * is not dimmed; then by the order of the layers and `properties.sortKey`.
 */
export function findLocationsAt(
  map: Map,
  place: PointLike | [PointLike, PointLike],
  emphasizedIds?: string[],
): MapGeoJSONFeature[] {
  const layers = clickableLocationLayerIds.filter((id) => map.getLayer(id))
  if (layers.length === 0) return []
  const emphasized = emphasizedIds && new Set(emphasizedIds)
  const rank = ({ geometry, properties }: MapGeoJSONFeature) => {
    if (geometry.type !== 'Point') return 2
    return emphasized?.has(properties.locationId) === false ? 1 : 0
  }
  return map
    .queryRenderedFeatures(place, { layers })
    .sort(
      (a, b) =>
        rank(a) - rank(b) ||
        layers.indexOf(a.layer.id) - layers.indexOf(b.layer.id) ||
        b.properties.sortKey - a.properties.sortKey,
    )
}

export interface Place {
  lng: number
  lat: number
}

/** Where a location is: of a line on it, of an area in the middle */
export function getLocationPlace({
  geometry,
  properties,
}: Feature<Geometry, Location>): Place | undefined {
  if (geometry.type === 'Point') return toPlace(geometry.coordinates)
  // The marker of a selected area stands there too
  const own = toPlace([
    Number(properties.lon || Number.NaN),
    Number(properties.lat || Number.NaN),
  ])
  if (own) return own
  if (geometry.type === 'LineString') {
    return toPlace(
      geometry.coordinates[Math.floor(geometry.coordinates.length / 2)],
    )
  }
  const middle = getGeometryBounds(geometry)?.getCenter()
  return middle && { lng: middle.lng, lat: middle.lat }
}

function toPlace([lng, lat]: number[] = []): Place | undefined {
  return Number.isFinite(lng) && Number.isFinite(lat) ? { lng, lat } : undefined
}
