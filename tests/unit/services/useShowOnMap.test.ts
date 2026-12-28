// @vitest-environment jsdom
import type { Location } from '@deltares/fews-pi-requests'
import type { Feature, FeatureCollection, Geometry } from 'geojson'
import { effectScope, nextTick, shallowRef, type EffectScope } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { useShowOnMap, type ShowOnMapRequest } from '@/services/useShowOnMap'

/** A map of 800 by 600 around 0, 0, with 10 px per degree at zoom 5 */
const size = vi.hoisted(() => ({ width: 800, height: 600 }))
const map = vi.hoisted(() => {
  const handlers = new Map<string, (event: object) => void>()
  return {
    handlers,
    on: (name: string, handler: (event: object) => void) =>
      handlers.set(name, handler),
    off: (name: string) => handlers.delete(name),
    getContainer: vi.fn(),
    getCanvas: vi.fn(),
    getCanvasContainer: vi.fn(),
    getZoom: () => 5,
    getCenter: () => ({ lng: 0, lat: 0 }),
    project: ([lng, lat]: [number, number]) => ({
      x: 400 + lng * 10,
      y: 300 - lat * 10,
    }),
    resize: vi.fn(),
    easeTo: vi.fn(),
  }
})
vi.mock('@/services/useMap', () => ({ useMap: () => ({ map }) }))

const feature = (
  locationId: string,
  geometry: Geometry,
): Feature<Geometry, Location> => ({
  type: 'Feature',
  geometry,
  properties: { locationId } as Location,
})
const point = (id: string, ...coordinates: number[]) =>
  feature(id, { type: 'Point', coordinates })

const geojson: FeatureCollection<Geometry, Location> = {
  type: 'FeatureCollection',
  features: [
    point('here', 5, 5),
    point('east', 60, 5),
    point('covered', 30, 5),
    point('other-world', 365, 5),
    feature('basin', {
      type: 'Polygon',
      coordinates: [
        [
          [38, 0],
          [48, 0],
          [48, 6],
          [38, 0],
        ],
      ],
    }),
    feature('nowhere', { type: 'GeometryCollection', geometries: [] }),
  ],
}

let scope: EffectScope
let canvas: HTMLElement
let hasPanel: boolean
const request = shallowRef<ShowOnMapRequest>()
const settings = shallowRef<Parameters<typeof useShowOnMap>[0]['settings']>()

async function frames() {
  await nextTick()
  for (let i = 0; i < 3; i++) {
    await new Promise((resolve) => requestAnimationFrame(resolve))
  }
}
async function show(locationId: string) {
  request.value = { locationId }
  await frames()
}
/** Where the location gets, in px */
function getTarget() {
  expect(map.easeTo).toHaveBeenCalledTimes(1)
  const { offset, zoom } = map.easeTo.mock.calls[0][0]
  return { x: offset[0] + 400, y: offset[1] + 300, zoom }
}

beforeEach(() => {
  vi.clearAllMocks()
  Object.assign(size, { width: 800, height: 600 })
  canvas = document.createElement('div')
  const panel = document.createElement('div')
  hasPanel = false
  const element = {
    get clientWidth() {
      return size.width
    },
    get clientHeight() {
      return size.height
    },
    getBoundingClientRect: () => ({ left: 0, top: 0 }),
  }
  map.getContainer.mockReturnValue(element)
  map.getCanvas.mockReturnValue(element)
  map.getCanvasContainer.mockReturnValue(canvas)
  document.elementFromPoint = (x) => (hasPanel && x > 600 ? panel : canvas)
  request.value = undefined
  settings.value = {
    minZoom: { level: 0 },
    maxZoom: { level: 24 },
  } as never
  scope = effectScope()
  scope.run(() =>
    useShowOnMap({
      request,
      geojson,
      settings: () => settings.value as never,
    }),
  )
})
afterEach(() => scope.stop())

describe('useShowOnMap', () => {
  it('does not move the map to a location that can be seen', async () => {
    await show('here')
    expect(map.easeTo).not.toHaveBeenCalled()
  })

  it('brings one outside the map just inside, at the same zoom', async () => {
    await show('east')
    expect(getTarget()).toEqual({ x: 784, y: 250, zoom: 5 })
  })

  it('brings one out from behind a panel', async () => {
    await show('covered')
    expect(map.easeTo).not.toHaveBeenCalled()

    hasPanel = true
    await show('covered')
    const { x, y } = getTarget()
    expect(x).toBeLessThanOrEqual(600)
    expect(x).toBeGreaterThan(540)
    expect(y).toBe(250)
  })

  it('takes the copy of the world that is on the map', async () => {
    await show('other-world')
    expect(map.easeTo).not.toHaveBeenCalled()
  })

  it('zooms no further than the zoom range needs', async () => {
    settings.value = { minZoom: { level: 7 }, maxZoom: { level: 24 } } as never
    await show('here')
    expect(getTarget()).toEqual({ x: 450, y: 250, zoom: 7 })
  })

  it('brings all of an area into view', async () => {
    await show('basin')
    // It is 100 px wide
    expect(getTarget()).toMatchObject({ x: 750, zoom: 5 })
  })

  it('leaves the map for what has no place or is not there', async () => {
    await show('nowhere')
    await show('unknown')
    expect(map.easeTo).not.toHaveBeenCalled()
  })

  it('waits while the chart covers the map', async () => {
    Object.assign(size, { width: 0, height: 0 })
    await show('east')
    expect(map.easeTo).not.toHaveBeenCalled()

    Object.assign(size, { width: 800, height: 600 })
    map.handlers.get('resize')!({})
    expect(map.easeTo).toHaveBeenCalledTimes(1)
    map.handlers.get('resize')!({})
    expect(map.easeTo).toHaveBeenCalledTimes(1)
  })

  it('forgets it when the user moves the map first', async () => {
    Object.assign(size, { width: 0, height: 0 })
    await show('east')
    map.handlers.get('movestart')!({ originalEvent: {} })
    Object.assign(size, { width: 800, height: 600 })
    map.handlers.get('resize')!({})
    expect(map.easeTo).not.toHaveBeenCalled()
  })

  it('does not ask for a motion that the user does not want', async () => {
    await show('east')
    // MapLibre honours prefers-reduced-motion for a move that is not essential
    expect(map.easeTo.mock.calls[0][0]).not.toHaveProperty('essential')
  })
})
