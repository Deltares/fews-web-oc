import type {
  LngLatBounds,
  Map as MapLibreMap,
  MapLibreEvent,
} from 'maplibre-gl'
import {
  computed,
  onScopeDispose,
  shallowRef,
  toValue,
  watch,
  type MaybeRefOrGetter,
} from 'vue'
import {
  getExtentHint,
  isInView,
  isWorldBox,
  type ExtentHint,
} from '@/lib/map/extent'
import { isAutomaticMove, moveOrigin } from '@/lib/map/moves'
import { useMap } from '@/services/useMap'
import { useSynchronizedMaps } from '@/services/useMapSync'

export type ExtentName = 'layer' | 'node' | 'locations'

/** Where the present view of a map comes from; `world`: nobody chose it */
type ViewOrigin = 'world' | 'automatic' | 'chosen'
const origins = new WeakMap<MapLibreMap, ViewOrigin>()

interface Options {
  /** Another node, or a layer that is opened without a node, is another view */
  viewId: MaybeRefOrGetter<string | undefined>
  /** The box in the configuration of the node. The map starts with it. */
  nodeBox: MaybeRefOrGetter<LngLatBounds | undefined>
  layerBox: MaybeRefOrGetter<LngLatBounds | undefined>
  /** The box of the layer can still come */
  isLayerLoading: MaybeRefOrGetter<boolean>
  locationsBox: MaybeRefOrGetter<LngLatBounds | undefined>
}

/** Around the locations, so that their icons are on the map as well, in px */
const LOCATIONS_PADDING = 40
/** For a single location, or some that are close together */
const LOCATIONS_MAX_ZOOM = 12

/**
 * Opens the map where the data is, and brings the user back there. The start
 * view of a node is the first of:
 *
 * 1. the view that the user chose, unless nothing of the node is in it,
 * 2. the box of the node,
 * 3. the view of the previous node, unless nothing of this node is in it,
 * 4. the box of the layer, if it is smaller than the world,
 * 5. the locations.
 *
 * Without any of them the map shows the world. Once the user has moved the map
 * it only moves by itself for another node, when nothing of it is in the view.
 *
 * To be used inside the map.
 */
export function useMapExtent(options: Options) {
  const { map } = useMap()
  const getSynchronizedMaps = useSynchronizedMaps(map)

  /**
   * A layer all over the world says nothing about where to look. FEWS also sends
   * such a box, with west just east of east, for some grids of a small area.
   */
  function getLayerBox() {
    const box = toValue(options.layerBox)
    return box && !isWorldBox(box) ? box : undefined
  }

  const boxes = computed<Record<ExtentName, LngLatBounds | undefined>>(() => ({
    layer: getLayerBox(),
    node: toValue(options.nodeBox),
    locations: toValue(options.locationsBox),
  }))
  const choices = computed(() =>
    (['layer', 'node', 'locations'] as const).filter(
      (name) => boxes.value[name],
    ),
  )

  const hint = shallowRef<ExtentHint>()
  function updateHint() {
    const { layer } = boxes.value
    hint.value =
      map && layer && !isPending && hasSize(map)
        ? getExtentHint(map, layer)
        : undefined
  }

  // The map was made with the box of the node
  let isPending = !boxes.value.node
  let isOpening = true
  if (map) origins.set(map, isPending ? 'world' : 'automatic')

  function moveTo(name: ExtentName, isAutomatic: boolean) {
    const box = boxes.value[name]
    if (!map || !box) return
    const { clientWidth, clientHeight } = map.getContainer()
    const isLocations = name === 'locations'
    map.fitBounds(
      box,
      {
        padding: isLocations
          ? Math.min(LOCATIONS_PADDING, clientWidth / 8, clientHeight / 8)
          : 0,
        ...(isLocations && { maxZoom: LOCATIONS_MAX_ZOOM }),
        // MapLibre jumps as well for who prefers reduced motion
        ...(isAutomatic && isOpening && { duration: 0 }),
      },
      moveOrigin(isAutomatic),
    )
  }

  /** Moves to the start view, as soon as it is known */
  function applyStartView() {
    // At the end of a move, or when the map gets a size, this is called again
    if (!map || !isPending || map.isMoving() || !hasSize(map)) return
    const target = getStartTarget()
    const box = target && boxes.value[target]
    if (!box) return
    isPending = false
    if (!isViewKept(map, target, box)) {
      const isMoved = target !== 'node' && followOthers()
      if (!isMoved) moveTo(target, true)
    }
    isOpening = false
  }

  /** Undefined while the box of the layer can still come */
  function getStartTarget(): ExtentName | undefined {
    const { node, layer } = boxes.value
    if (node) return 'node'
    if (toValue(options.isLayerLoading)) return undefined
    return layer ? 'layer' : 'locations'
  }

  /** The box of a node only gives way to a view that the user chose */
  function isViewKept(map: MapLibreMap, target: ExtentName, box: LngLatBounds) {
    const origin = origins.get(map)
    const canStay = target === 'node' ? origin === 'chosen' : origin !== 'world'
    return canStay && isInView(map.getBounds(), box)
  }

  /** Synchronised maps that are somewhere already are not moved away */
  function followOthers(): boolean {
    const other = getSynchronizedMaps().find(
      (other) => (origins.get(other) ?? 'world') !== 'world',
    )
    if (!map || !other) return false
    map.jumpTo(
      { center: other.getCenter(), zoom: other.getZoom() },
      moveOrigin(true),
    )
    return true
  }

  let camera = map && readCamera(map)
  function onMoveEnd(event: MapLibreEvent) {
    if (!map) return
    const former = camera
    camera = readCamera(map)
    if (isAutomaticMove(event)) {
      origins.set(map, 'automatic')
    } else if (!isResize(event, former, camera)) {
      origins.set(map, 'chosen')
      isPending = false
    }
    update()
  }

  function update() {
    applyStartView()
    updateHint()
  }

  map?.on('moveend', onMoveEnd)
  map?.on('resize', update)
  onScopeDispose(() => {
    map?.off('moveend', onMoveEnd)
    map?.off('resize', update)
  })

  watch(
    [() => toValue(options.viewId), () => boxes.value.node?.toString()],
    ([viewId], [formerViewId]) => {
      isPending = true
      // Another box for the same node does not undo what the user chose
      if (viewId === formerViewId && map && origins.get(map) === 'chosen') {
        isPending = false
      }
    },
  )
  watch(
    [
      () => toValue(options.viewId),
      boxes,
      () => toValue(options.isLayerLoading),
    ],
    update,
    { immediate: true },
  )

  return {
    choices,
    hint,
    zoomTo: (name: ExtentName) => moveTo(name, false),
  }
}

function hasSize(map: MapLibreMap): boolean {
  const { clientWidth, clientHeight } = map.getContainer()
  return clientWidth > 0 && clientHeight > 0
}

interface Camera {
  lng: number
  lat: number
  zoom: number
  minZoom: number
}

function readCamera(map: MapLibreMap): Camera {
  const { lng, lat } = map.getCenter()
  return { lng, lat, zoom: map.getZoom(), minZoom: map.getMinZoom() }
}

/** MapLibre also moves when its size changes, which can raise the least zoom */
function isResize(
  event: MapLibreEvent,
  former: Camera | undefined,
  camera: Camera,
): boolean {
  if (!former || (event as { originalEvent?: Event }).originalEvent) {
    return false
  }
  const isSameZoom =
    former.zoom === camera.zoom ||
    (camera.zoom === camera.minZoom && former.zoom < camera.zoom)
  return isSameZoom && former.lng === camera.lng && former.lat === camera.lat
}
