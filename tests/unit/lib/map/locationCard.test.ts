import { describe, expect, it } from 'vite-plus/test'
import type { Location } from '@deltares/fews-pi-requests'
import { getCardPosition } from '@/lib/map/cardPosition'
import { getLocationCard, groupCrossings } from '@/lib/map/locationCard'
import { getLocationPlace } from '@/lib/map/locationAt'
import type { Crossing } from '@/lib/thresholds/model'
import type { ThresholdKeyLevel } from '@/lib/thresholds/thresholdKey'

const now = Date.parse('2026-01-05T12:00:00Z')
const location = (more = {}): Location => ({
  locationId: 'weir',
  locationName: 'Weir',
  lat: '52',
  lon: '4',
  ...more,
})
const crossing = (more: Partial<Crossing> = {}): Crossing => ({
  locationId: 'weir',
  parameterId: 'H',
  levelId: 'two',
  levelName: 'Level 2',
  severity: 2,
  icon: 'two.svg',
  ...more,
})
const level = (id: string, severity: number): ThresholdKeyLevel => ({
  id,
  name: id,
  severity,
  isCrossed: true,
  isListed: true,
  marks: [{ icon: `${id}.svg`, kindIds: [] }],
})

describe('getLocationCard', () => {
  it('has the highest level, its first peak ahead, and what there is more', () => {
    const crossings = groupCrossings(
      {
        crossings: [
          crossing({ severity: 1, levelId: 'one', parameterId: 'Q' }),
          crossing({ maxValueTime: '2026-01-09T12:00:00Z', maxValue: 9 }),
          crossing({ maxValueTime: '2026-01-06T12:00:00Z', maxValue: 6 }),
          crossing({ severity: 0, levelId: 'none', parameterId: 'P' }),
        ],
        levelOrder: ['two', 'one'],
      },
      now,
    ).get('weir')
    const card = getLocationCard(location(), crossings)
    expect(card).toMatchObject({
      name: 'Weir',
      level: { name: 'Level 2', icon: 'two.svg' },
      crossing: { maxValue: 6 },
      extra: { kind: 'parameter', count: 1 },
    })
  })

  it('has only the name without a crossing above zero', () => {
    const none = groupCrossings({ crossings: [crossing({ severity: 0 })] }, now)
    expect(getLocationCard(location(), none.get('weir'))).toEqual({
      name: 'Weir',
    })
    expect(getLocationCard(location({ locationName: undefined }))).toEqual({
      name: 'weir',
    })
  })

  it('gives no peak of a lower level than the icon on the map has', () => {
    const higher = location({ thresholdSeverity: 3 })
    expect(getLocationCard(higher, [crossing()], [level('three', 3)])).toEqual({
      name: 'Weir',
      level: { name: 'three', severity: 3, icon: 'three.svg' },
    })
    // Two levels of that severity: it is not known which one
    expect(
      getLocationCard(higher, [], [level('a', 3), level('b', 3)]).level,
    ).toEqual({ name: '', severity: 3, icon: undefined })
  })
})

describe('getLocationPlace', () => {
  const area = {
    type: 'Polygon' as const,
    coordinates: [
      [
        [0, 50],
        [2, 50],
        [2, 54],
        [0, 50],
      ],
    ],
  }
  const line = {
    type: 'LineString' as const,
    coordinates: [
      [0, 50],
      [1, 53],
      [2, 50],
    ],
  }
  it('is that of the point, also for an area with one', () => {
    const place = (geometry: GeoJSON.Geometry, more = {}) =>
      getLocationPlace({
        type: 'Feature',
        geometry,
        properties: location(more),
      })
    expect(place({ type: 'Point', coordinates: [5, 51] })).toEqual({
      lng: 5,
      lat: 51,
    })
    expect(place(area)).toEqual({ lng: 4, lat: 52 })
    expect(place(area, { lon: '' })).toEqual({ lng: 1, lat: 52 })
    expect(place(line, { lon: '' })).toEqual({ lng: 1, lat: 53 })
    const empty = { type: 'Polygon' as const, coordinates: [] }
    expect(place(empty, { lon: '' })).toBeUndefined()
  })
})

describe('getCardPosition', () => {
  const card = { width: 100, height: 40 }
  const map = { width: 400, height: 300 }
  const position = (
    x: number,
    y: number,
    hasMarker = false,
    isFree: (x: number, y: number) => boolean = () => true,
  ) => getCardPosition({ x, y }, card, map, hasMarker, isFree)

  it('is above the location, and higher above a marker', () => {
    expect(position(200, 150)).toEqual({ x: 150, y: 96 })
    expect(position(200, 150, true)).toEqual({ x: 150, y: 62 })
  })
  it('stays in the map', () => {
    expect(position(10, 20)).toEqual({ x: 4, y: 34 })
    expect(position(395, 150).x).toBe(296)
  })
  it('goes to a side that nothing covers', () => {
    expect(position(200, 150, false, (_, y) => y > 145)).toEqual({
      x: 150,
      y: 164,
    })
  })
  it('goes aside of a menu that covers a part of it', () => {
    expect(position(200, 150, false, (x) => x < 220)).toEqual({ x: 86, y: 130 })
    expect(position(110, 150, false, (x) => x < 130)).toEqual({ x: 30, y: 96 })
  })
  it('is below when there is no room at all', () => {
    expect(
      getCardPosition(
        { x: 5, y: 5 },
        card,
        { width: 50, height: 30 },
        false,
        () => true,
      ).y,
    ).toBe(19)
  })
})
