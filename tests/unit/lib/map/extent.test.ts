import { LngLatBounds } from 'maplibre-gl'
import { describe, expect, it } from 'vite-plus/test'
import {
  findUsefulBox,
  getExtentHint,
  getLocationsBox,
  isInView,
  isWorldBox,
  toValidBox,
} from '@/lib/map/extent'

const box = (west: number, south: number, east: number, north: number) =>
  new LngLatBounds([west, south, east, north])

describe('isInView', () => {
  const view = box(0, 0, 10, 10)
  it.each([
    ['inside', box(2, 2, 3, 3), true],
    ['around the view', box(-20, -20, 20, 20), true],
    ['partly', box(9, 9, 20, 20), true],
    ['east', box(11, 2, 12, 3), false],
    ['west', box(-5, 2, -1, 3), false],
    ['north', box(2, 11, 3, 12), false],
    ['south', box(2, -5, 3, -1), false],
    ['on another copy of the world', box(362, 2, 363, 3), true],
    ['next to it on another copy', box(-349, 2, -348, 3), false],
  ])('%s', (_name, layer, expected) => {
    expect(isInView(view, layer)).toBe(expected)
  })
})

it('knows a box across the date line', () => {
  const layer = toValidBox(box(170, -20, -170, 20))!
  expect(isWorldBox(layer)).toBe(false)
  expect(isInView(box(172, 0, 178, 5), layer)).toBe(true)
  expect(isInView(box(-178, 0, -172, 5), layer)).toBe(true)
  expect(isInView(box(0, 0, 10, 5), layer)).toBe(false)
})

describe('getExtentHint', () => {
  const map = (scale: number) => ({
    getBounds: () => box(0, 0, 10, 10),
    project: (lngLat: unknown) => {
      const { lng, lat } = lngLat as { lng: number; lat: number }
      return { x: lng * scale, y: -lat * scale }
    },
  })
  const hint = (scale: number, layer: LngLatBounds) =>
    getExtentHint(map(scale) as Parameters<typeof getExtentHint>[0], layer)

  it('is for a layer that cannot be seen', () => {
    expect(hint(100, box(20, 2, 30, 3))).toBe('outside')
    expect(hint(10, box(2, 2, 3, 3))).toBe('small')
    expect(hint(100, box(2, 2, 3, 3))).toBeUndefined()
    // Narrow, but long enough to find
    expect(hint(10, box(2, 2, 2.1, 8))).toBeUndefined()
  })
})

describe('boxes', () => {
  it('has no box without locations or with coordinates that are not known', () => {
    expect(
      getLocationsBox({ type: 'FeatureCollection', features: [] }),
    ).toBeUndefined()
    expect(toValidBox(undefined)).toBeUndefined()
    expect(toValidBox({ toArray: () => [[Number.NaN, 0]] } as never)).toBe(
      undefined,
    )
  })

  it('goes around all locations', () => {
    const point = (coordinates: number[]) => ({
      type: 'Feature' as const,
      properties: {},
      geometry: { type: 'Point' as const, coordinates },
    })
    const locations = getLocationsBox({
      type: 'FeatureCollection',
      features: [point([4, 52]), point([6, 51])],
    })
    expect(locations?.toArray()).toEqual([
      [4, 51],
      [6, 52],
    ])
  })

  it('knows a layer of the whole world', () => {
    expect(isWorldBox(box(-180, -85, 180, 85))).toBe(true)
    expect(isWorldBox(box(-30, 30, 60, 70))).toBe(false)
  })

  it('finds the first box that says where to look', () => {
    const basin = box(3, 50, 7, 53)
    expect(findUsefulBox([undefined, basin])).toBe(basin)
    expect(findUsefulBox([box(-180, -85, 180, 85), basin])).toBe(basin)
    // West just east of east, or no size at all
    expect(findUsefulBox([box(0.1, -85, -0.1, 85)])).toBeUndefined()
    expect(findUsefulBox([box(180, -85, 180, 85)])).toBeUndefined()
    // Across the date line
    expect(findUsefulBox([box(170, 0, -170, 10)])?.getEast()).toBe(190)
  })
})
