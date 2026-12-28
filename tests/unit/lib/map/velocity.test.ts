import { toMercator } from '@turf/projection'
import { describe, expect, it } from 'vite-plus/test'
import {
  getCompassPoint,
  getVelocityField,
  readVelocity,
  type VelocityField,
} from '@/lib/map/velocity'

const WORLD = 2 * Math.PI * 6_378_137
const [west, south] = toMercator([0, 40])
const [east, north] = toMercator([10, 50])

/** 2 x 2 pixels of -1 to 1 m/s, as RGB; the last one has no velocity */
const field = (more: Partial<VelocityField> = {}): VelocityField => ({
  // north-west, north-east, south-west, south-east
  data: new Uint8Array([200, 200, 0, 0, 128, 0, 128, 128, 0, 255, 255, 0]),
  width: 2,
  height: 2,
  uOffset: -1,
  vOffset: -1,
  uScale: 2,
  vScale: 2,
  area: [west, south, east, north],
  time: new Date('2026-12-26T06:00:00Z'),
  ...more,
})
const northWest = { lng: 2, lat: 48 }
const northEast = { lng: 8, lat: 48 }
const southWest = { lng: 2, lat: 42 }
const southEast = { lng: 8, lat: 42 }

describe('readVelocity', () => {
  it('reads speed and direction of the pixel of the point', () => {
    const reading = readVelocity(field(), northWest)
    expect(reading).toMatchObject({ status: 'velocity', direction: 45 })
    expect(reading).toHaveProperty('decimals', 2)
    expect((reading as { speed: number }).speed).toBeCloseTo(0.804, 3)
    expect(readVelocity(field(), northEast)).toMatchObject({ direction: 270 })
  })

  it('gives no direction when the speed is within two steps of zero', () => {
    const reading = readVelocity(field(), southWest)
    expect(reading).toMatchObject({ status: 'velocity', direction: undefined })
  })

  it('has no more decimals than the step allows', () => {
    const coarse = field({ uOffset: -10, vOffset: -10, uScale: 20, vScale: 20 })
    expect(readVelocity(coarse, northWest)).toHaveProperty('decimals', 1)
  })

  it('gives only the compass for the direction of a slow speed', () => {
    const slow = field({ data: new Uint8Array([133, 133, 0]) })
    const one = { ...slow, width: 1, height: 1 }
    expect(readVelocity(one, northWest)).toMatchObject({
      direction: 45,
      isDirectionRough: true,
    })
    expect(readVelocity(field(), northWest)).toMatchObject({
      isDirectionRough: false,
    })
  })

  it('has no decimals finer than one step', () => {
    const data = new Uint8Array([200, 200, 0])
    // A step of 0.031
    const one = field({ data, width: 1, height: 1, uScale: 7.9, vScale: 7.9 })
    expect(readVelocity(one, northWest)).toHaveProperty('decimals', 1)
  })

  it('knows a missing pixel, also a transparent one', () => {
    expect(readVelocity(field(), southEast)).toEqual({ status: 'none' })
    const data = new Uint8Array([200, 200, 0, 0])
    const transparent = field({ data, width: 1, height: 1 })
    expect(readVelocity(transparent, northWest)).toEqual({ status: 'none' })
  })

  it('reads the corners, and nothing outside the picture', () => {
    for (const point of [
      { lng: 0, lat: 49.999 },
      { lng: 9.999, lat: 40.001 },
    ]) {
      expect(readVelocity(field(), point).status).not.toBe('outOfView')
    }
    for (const point of [
      { lng: -0.1, lat: 45 },
      { lng: 10.1, lat: 45 },
      { lng: 5, lat: 50.1 },
      { lng: 5, lat: 39.9 },
    ]) {
      expect(readVelocity(field(), point)).toEqual({ status: 'outOfView' })
    }
  })

  it('finds the point in another copy of the world', () => {
    const shifted = field({
      area: [west + WORLD, south, east + WORLD, north],
    })
    const expected = readVelocity(field(), northWest)
    expect(readVelocity(shifted, northWest)).toEqual(expected)
    const beyond = { lng: northWest.lng - 360, lat: northWest.lat }
    expect(readVelocity(field(), beyond)).toEqual(expected)
  })
})

describe('getVelocityField', () => {
  const { time, area, data, ...image } = field()
  const layer = {
    visualiser: { velocityImage: { data, ...image } },
    boundingBoxWMS: area,
  }

  it('takes the picture of the visualiser with its area and time', () => {
    expect(getVelocityField(layer, time.getTime())).toEqual(field())
  })

  it.each([
    ['no layer', null],
    ['no visualiser', { boundingBoxWMS: area }],
    ['no area', { ...layer, boundingBoxWMS: null }],
    ['another image', { ...layer, visualiser: { velocityImage: {} } }],
    [
      'other bytes per pixel',
      {
        ...layer,
        visualiser: { velocityImage: { ...image, data: data.slice(0, 4) } },
      },
    ],
  ])('is undefined with %s', (_, other) => {
    expect(getVelocityField(other, time.getTime())).toBeUndefined()
  })

  it('is undefined without a time', () => {
    expect(getVelocityField(layer, undefined)).toBeUndefined()
    expect(getVelocityField(layer, Number.NaN)).toBeUndefined()
  })
})

describe('getCompassPoint', () => {
  it.each([
    [0, 'n'],
    [22, 'n'],
    [23, 'ne'],
    [308, 'nw'],
    [359, 'n'],
  ])('of %i degrees is %s', (degrees, expected) => {
    expect(getCompassPoint(degrees)).toBe(expected)
  })
})
