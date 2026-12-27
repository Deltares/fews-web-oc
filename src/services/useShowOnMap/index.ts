import type { Location } from '@deltares/fews-pi-requests'
import type { Feature, FeatureCollection, Geometry } from 'geojson'
import type { LngLat, Map } from 'maplibre-gl'
import {
  nextTick,
  onScopeDispose,
  toValue,
  watch,
  type MaybeRefOrGetter,
} from 'vue'
import { getZoomRange } from '@/lib/map'
import { getGeometryBounds } from '@/lib/map/extent'
import { getSmallestShift, type Box } from '@/lib/map/freeSpace'
import type { DeepRequiredMapSettings } from '@/lib/topology/componentSettings'
import { useMap } from '@/services/useMap'

/** Around a point, in px: its icon, and the marker above it when selected */
const POINT_BOX: Box = { left: -16, top: -36, right: 16, bottom: 16 }

/** The same with room for the card of the location above it */
const CARD_BOX: Box = { left: -145, top: -90, right: 145, bottom: 16 }

export interface ShowOnMapRequest {
  locationId: string
  /** The card of the location has to be seen as well */
  withCard?: boolean
}

interface Options {
  /** A new object for each time the user asks for it */
  request: MaybeRefOrGetter<ShowOnMapRequest | undefined>
  geojson: MaybeRefOrGetter<FeatureCollection<Geometry, Location>>
  settings: MaybeRefOrGetter<
    Pick<DeepRequiredMapSettings['locationsLayer'], 'minZoom' | 'maxZoom'>
  >
}

/**
 * Moves the map to a location the user asked for, when it cannot be seen: it is
 * outside the map, behind a panel or a control, or outside its zoom range. It
 * is the smallest move that does it, and nothing else moves the map.
 *
 * To be used inside the map.
 */
export function useShowOnMap(options: Options) {
  const { map } = useMap()
  /** What could not be shown yet: the map has no size while the chart covers it */
  let waiting: ShowOnMapRequest | undefined

  async function show(request: ShowOnMapRequest) {
    waiting = request
    // The panel or chart that opens with it takes its place first
    await nextTick()
    await new Promise((resolve) => requestAnimationFrame(resolve))
    await new Promise((resolve) => requestAnimationFrame(resolve))
    if (waiting === request) showWaiting()
  }

  function showWaiting() {
    if (!map || !waiting) return
    const container = map.getContainer()
    if (!container.clientWidth || !container.clientHeight) return
    const canvas = map.getCanvas()
    if (
      canvas.clientWidth !== container.clientWidth ||
      canvas.clientHeight !== container.clientHeight
    ) {
      map.resize()
      // Its event can have shown the location
      if (!waiting) return
    }
    const { locationId, withCard } = waiting
    const feature = toValue(options.geojson).features.find(
      ({ properties }) => properties.locationId === locationId,
    )
    if (
      !feature ||
      moveTo(
        map,
        feature,
        toValue(options.settings),
        withCard ? CARD_BOX : POINT_BOX,
      )
    ) {
      waiting = undefined
    }
  }

  watch(
    () => toValue(options.request),
    (request) => {
      if (request) void show(request)
      else waiting = undefined
    },
  )
  /** Who moves the map meanwhile has found another place to look at */
  const onMoveStart = (event: { originalEvent?: Event }) => {
    if (event.originalEvent) waiting = undefined
  }
  map?.on('movestart', onMoveStart)
  map?.on('resize', showWaiting)
  onScopeDispose(() => {
    waiting = undefined
    map?.off('resize', showWaiting)
    map?.off('movestart', onMoveStart)
  })

  return { show }
}

/** Returns whether the location can be seen now, or once the map has moved */
function moveTo(
  map: Map,
  feature: Feature<Geometry, Location>,
  settings: Parameters<typeof getZoomRange>[1],
  around: Box,
): boolean {
  const bounds = getGeometryBounds(feature.geometry)
  if (!bounds) return true
  const container = map.getContainer()
  const size = { width: container.clientWidth, height: container.clientHeight }

  const current = map.getZoom()
  const range = getZoomRange(feature.properties, settings)
  const zoom = Math.min(Math.max(current, range.minZoom), range.maxZoom)
  const scale = 2 ** (zoom - current)

  // The copy of the world that is nearest to the middle of the map
  const center = bounds.getCenter()
  const world = Math.round((map.getCenter().lng - center.lng) / 360) * 360
  const project = ({ lng, lat }: LngLat) => map.project([lng + world, lat])
  const middle = project(center)
  const topLeft = project(bounds.getNorthWest())
  const bottomRight = project(bounds.getSouthEast())
  const isPoint = feature.geometry.type === 'Point'
  // Zooming around the location itself keeps it where it is
  const box = isPoint
    ? {
        left: middle.x + around.left,
        top: middle.y + around.top,
        right: middle.x + around.right,
        bottom: middle.y + around.bottom,
      }
    : {
        left: middle.x + (topLeft.x - middle.x) * scale,
        top: middle.y + (topLeft.y - middle.y) * scale,
        right: middle.x + (bottomRight.x - middle.x) * scale,
        bottom: middle.y + (bottomRight.y - middle.y) * scale,
      }

  const canvas = map.getCanvasContainer()
  const origin = container.getBoundingClientRect()
  // The canvas holds the markers too
  const isFree = (x: number, y: number) =>
    canvas.contains(document.elementFromPoint(origin.left + x, origin.top + y))
  const shift = getSmallestShift(box, size, isFree)
  if (!shift) return false
  if (!shift.x && !shift.y && zoom === current) return true

  // MapLibre jumps instead for who prefers reduced motion
  map.easeTo({
    center: [center.lng + world, center.lat],
    zoom,
    offset: [
      middle.x + shift.x - size.width / 2,
      middle.y + shift.y - size.height / 2,
    ],
    duration: 400,
  })
  return true
}
