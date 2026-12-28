import { LngLatBounds, type Map as MapLibreMap } from 'maplibre-gl'
import { effectScope, nextTick, ref, shallowRef, type EffectScope } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { useMapExtent } from '@/services/useMapExtent'

type Listener = (event: object) => void
type Box = [number, number, number, number]

/** A map with a view that is a box, and nothing else */
class FakeMap {
  view: Box = [-180, -85, 180, 85]
  size = { clientWidth: 800, clientHeight: 400 }
  moves: { options: object; box: Box }[] = []
  private readonly listeners = new Map<string, Set<Listener>>()
  on = (name: string, listener: Listener) => {
    const listeners = this.listeners.get(name) ?? new Set()
    this.listeners.set(name, listeners.add(listener))
  }
  off = (name: string, listener: Listener) =>
    this.listeners.get(name)?.delete(listener)
  fire = (name: string, event: object = {}) =>
    this.listeners.get(name)?.forEach((listener) => listener(event))
  isMoving = () => false
  getContainer = () => this.size
  getBounds = () => new LngLatBounds(this.view)
  getCenter = () => this.getBounds().getCenter()
  getZoom = () => 360 / (this.view[2] - this.view[0])
  getMinZoom = () => 1
  project = ({ lng, lat }: { lng: number; lat: number }) => ({
    x: lng * this.getZoom() * 2,
    y: -lat * this.getZoom() * 2,
  })
  jumpTo = (_camera: object, event: object) => this.fire('moveend', event)
  fitBounds = (box: LngLatBounds, options: object, event: object) => {
    const view = box.toArray().flat() as Box
    this.moves.push({ options, box: view })
    this.setView(view, event)
  }
  setView(view: Box, event: object = {}) {
    this.view = view
    this.fire('moveend', event)
  }
}

const fake = vi.hoisted(() => ({
  map: undefined as unknown,
  others: [] as unknown[],
}))
vi.mock('@/services/useMap', () => ({ useMap: () => ({ map: fake.map }) }))
vi.mock('@/services/useMapSync', () => ({
  useSynchronizedMaps: () => () => fake.others as MapLibreMap[],
}))

const basin: Box = [10, 44, 20, 48]
const reach: Box = [12, 45, 14, 46]
const coast: Box = [100, 0, 110, 10]
const world: Box = [-180, -85, 180, 85]

let map: FakeMap
let scope: EffectScope
beforeEach(() => {
  map = new FakeMap()
  fake.map = map
  fake.others = []
  scope = effectScope()
})
afterEach(() => scope.stop())

function setup(start: { node?: Box; layer?: Box; locations?: Box } = {}) {
  const toBox = (box?: Box) => box && new LngLatBounds(box)
  const viewId = ref('a')
  const nodeBox = shallowRef(toBox(start.node))
  const layerBox = shallowRef(toBox(start.layer))
  const locationsBox = shallowRef(toBox(start.locations))
  const isLayerLoading = ref(false)
  if (start.node) map.view = start.node
  const extent = scope.run(() =>
    useMapExtent({ viewId, nodeBox, layerBox, locationsBox, isLayerLoading }),
  )!
  async function openNode(id: string, boxes: typeof start) {
    viewId.value = id
    nodeBox.value = toBox(boxes.node)
    layerBox.value = toBox(boxes.layer)
    locationsBox.value = toBox(boxes.locations)
    await nextTick()
  }
  return { ...extent, openNode, layerBox, isLayerLoading, toBox }
}

describe('the start view', () => {
  it('stays at the box of the node, which the map starts with', () => {
    setup({ node: basin, layer: coast })
    expect(map.moves).toEqual([])
  })

  it.each([
    ['the layer', { layer: reach, locations: basin }, reach],
    [
      'the locations when the layer is of the world',
      { layer: world, locations: basin },
      basin,
    ],
    ['the locations without a layer', { locations: basin }, basin],
  ])('is %s', (_name, boxes, expected) => {
    setup(boxes)
    expect(map.view).toEqual(expected)
    // At once: nobody has seen another view yet
    expect(map.moves).toEqual([
      { box: expected, options: expect.objectContaining({ duration: 0 }) },
    ])
  })

  it('is the world without anything to look at', () => {
    setup()
    expect(map.moves).toEqual([])
  })

  it('waits for the layer', async () => {
    const extent = setup()
    extent.isLayerLoading.value = true
    await extent.openNode('b', { locations: basin })
    expect(map.moves).toEqual([])
    extent.layerBox.value = extent.toBox(reach)
    extent.isLayerLoading.value = false
    await nextTick()
    expect(map.view).toEqual(reach)
  })

  it('waits until the map has a size', () => {
    map.size = { clientWidth: 0, clientHeight: 400 }
    setup({ layer: reach })
    expect(map.moves).toEqual([])
    map.size = { clientWidth: 800, clientHeight: 400 }
    map.fire('resize')
    expect(map.view).toEqual(reach)
  })

  it('does not come after the user has moved the map', async () => {
    const extent = setup()
    map.setView(coast)
    extent.layerBox.value = extent.toBox(reach)
    await nextTick()
    expect(map.view).toEqual(coast)
  })
})

describe('the view at another node', () => {
  it('goes to the box of the node', async () => {
    const { openNode } = setup({ node: basin })
    await openNode('b', { node: reach })
    expect(map.view).toEqual(reach)
  })

  it('is kept when the user chose it and the node is in it', async () => {
    const { openNode } = setup({ node: basin })
    map.setView([11, 44, 15, 47])
    await openNode('b', { node: reach })
    expect(map.moves).toEqual([])
    await openNode('c', { node: coast })
    expect(map.view).toEqual(coast)
  })

  it('is kept at a node without a box, unless its layer is not in it', async () => {
    const { openNode } = setup({ node: basin })
    await openNode('b', { layer: reach })
    expect(map.moves).toEqual([])
    await openNode('c', { layer: coast })
    expect(map.view).toEqual(coast)
  })

  it('does not follow another layer of the same node', async () => {
    const extent = setup({ layer: reach })
    extent.layerBox.value = extent.toBox(coast)
    await nextTick()
    expect(map.view).toEqual(reach)
    expect(extent.hint.value).toBe('outside')
  })
})

describe('in a dashboard', () => {
  it('goes where the synchronised maps are', () => {
    const other = new FakeMap()
    fake.map = other
    setup({ node: basin })
    fake.map = map
    fake.others = [other]
    const jump = vi.spyOn(map, 'jumpTo')
    setup({ layer: reach })
    expect(jump).toHaveBeenCalledOnce()
    expect(map.moves).toEqual([])
  })
})

describe('the way back', () => {
  it('offers only what there is', async () => {
    const { choices, openNode } = setup({ node: basin })
    expect(choices.value).toEqual(['node'])
    await openNode('b', { layer: reach, locations: basin })
    expect(choices.value).toEqual(['layer', 'locations'])
    await openNode('c', {})
    expect(choices.value).toEqual([])
  })

  it('does not offer a layer that covers the world', () => {
    // As FEWS sends it for a grid of a small area: west is just east of east
    const wrapped: Box = [-45, -85, -45.1 + 360, 85]
    const { choices, hint } = setup({ node: basin, layer: wrapped })
    expect(choices.value).toEqual(['node'])
    expect(hint.value).toBeUndefined()
  })

  it('counts as a choice of the user', async () => {
    const { zoomTo, openNode, hint } = setup({ node: coast, layer: reach })
    expect(hint.value).toBe('outside')
    zoomTo('layer')
    expect(map.view).toEqual(reach)
    expect(hint.value).toBeUndefined()
    await openNode('b', { node: basin })
    expect(map.view).toEqual(reach)
  })

  it('says that the layer is very small', () => {
    const { hint } = setup({ node: world, layer: reach })
    expect(hint.value).toBe('small')
  })
})
