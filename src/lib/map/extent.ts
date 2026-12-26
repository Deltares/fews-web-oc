import bbox from '@turf/bbox'
import type { FeatureCollection, Geometry } from 'geojson'
import { LngLatBounds, type Map } from 'maplibre-gl'

/** From this many degrees on, a layer covers the whole world */
const WORLD_WIDTH = 350
/** A layer whose longest side is shorter, in px, is hard to find */
const SMALL_SIZE = 32

export type ExtentHint = 'outside' | 'small'

/** The box around all locations, undefined without any */
export function getLocationsBox(
  geojson: FeatureCollection,
): LngLatBounds | undefined {
  if (geojson.features.length === 0) return undefined
  const [west, south, east, north] = bbox(geojson)
  return toValidBox(new LngLatBounds([west, south, east, north]))
}

export function toValidBox(
  box: LngLatBounds | undefined,
): LngLatBounds | undefined {
  if (!box?.toArray().flat().every(Number.isFinite)) return undefined
  const [west, south, east, north] = box.toArray().flat()
  // Across the date line
  return west > east ? new LngLatBounds([west, south, east + 360, north]) : box
}

export function isWorldBox(box: LngLatBounds): boolean {
  return box.getEast() - box.getWest() >= WORLD_WIDTH
}

/**
 * The first box that says where to look. One around the whole world does not,
 * and neither does one without a size: FEWS sends such boxes for some grids of
 * a small area, with west just east of east.
 */
export function findUsefulBox(
  boxes: (LngLatBounds | undefined)[],
): LngLatBounds | undefined {
  return boxes
    .map(toValidBox)
    .find((box) => box && !isWorldBox(box) && box.getEast() > box.getWest())
}

/** Whether a part of the box is in the view, on any copy of the world */
export function isInView(view: LngLatBounds, box: LngLatBounds): boolean {
  if (box.getNorth() < view.getSouth() || box.getSouth() > view.getNorth()) {
    return false
  }
  // The first copy of the box that does not end west of the view
  const copy = Math.ceil((view.getWest() - box.getEast()) / 360) * 360
  return box.getWest() + copy <= view.getEast()
}

/** Why the user may not see the layer, undefined when it is in sight */
export function getExtentHint(
  map: Pick<Map, 'getBounds' | 'project'>,
  box: LngLatBounds,
): ExtentHint | undefined {
  if (!isInView(map.getBounds(), box)) return 'outside'
  const start = map.project(box.getNorthWest())
  const end = map.project(box.getSouthEast())
  const size = Math.max(Math.abs(end.x - start.x), Math.abs(end.y - start.y))
  return size < SMALL_SIZE ? 'small' : undefined
}

export function getGeometryBounds(
  geometry: Geometry,
): LngLatBounds | undefined {
  const bounds = new LngLatBounds()
  const add = (coordinates: unknown): void => {
    if (!Array.isArray(coordinates)) return
    if (typeof coordinates[0] === 'number') {
      bounds.extend([coordinates[0], coordinates[1]])
    } else coordinates.forEach(add)
  }
  if (geometry.type === 'GeometryCollection') {
    geometry.geometries.forEach((part) => {
      if ('coordinates' in part) add(part.coordinates)
    })
  } else add(geometry.coordinates)
  return bounds.isEmpty() ? undefined : bounds
}
