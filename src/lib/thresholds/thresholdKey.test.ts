import type { Location } from '@deltares/fews-pi-requests'
import { describe, expect, it } from 'vite-plus/test'
import type { Crossing } from './model'
import { getKeyLevels, type KeySource } from './thresholdKey'

const iconUrl = (name: string) => `icons/${name}`

function location(
  locationId: string,
  thresholdSeverity?: number,
  thresholdIconName?: string,
  iconName = 'gauge.svg',
): GeoJSON.Feature<GeoJSON.Point, Location> {
  return {
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [5, 52] },
    properties: {
      locationId,
      iconName,
      thresholdSeverity,
      thresholdIconName,
    } as Location,
  }
}

const crossing = (locationId: string, levelId: string, severity: number) =>
  ({ locationId, levelId, severity }) as Crossing

function source(crossings: Crossing[], hasCounts = true): KeySource {
  const count = (id: string) =>
    crossings.filter(({ levelId }) => levelId === id).length
  return {
    levels: [
      {
        id: 'high',
        name: 'High',
        severity: 2,
        icon: 'icons/high.svg',
        locationCount: count('high'),
      },
      {
        id: 'low',
        name: 'Low',
        severity: 1,
        icon: 'icons/low.svg',
        locationCount: count('low'),
      },
      { id: 'none', name: 'None', severity: 0, locationCount: 7 },
    ],
    crossings,
    levelOrder: ['low', 'high', 'none'],
    hasCounts,
  }
}

const crossed = (levels: ReturnType<typeof getKeyLevels>) =>
  levels
    .filter(({ isCrossed }) => isCrossed)
    .map(({ name, severity, count }) => [name || severity, count])

describe('getKeyLevels', () => {
  it('has all levels, highest first, and says which are crossed', () => {
    const levels = getKeyLevels(
      [location('a', 1, 'low.svg'), location('b')],
      source([crossing('a', 'low', 1)]),
      iconUrl,
    )
    expect(levels.map(({ id }) => id)).toEqual(['high', 'low', 'none'])
    expect(crossed(levels)).toEqual([['Low', 1]])
    // A level that is not on the map keeps the icon of FEWS
    expect(levels[0].marks).toEqual([{ icon: 'icons/high.svg', kindIds: [] }])
    expect(levels[2].count).toBe(7)
  })

  it('counts a location that is not on the map', () => {
    const levels = getKeyLevels([], source([crossing('a', 'high', 2)]), iconUrl)
    expect(crossed(levels)).toEqual([['High', 1]])
  })

  it('uses what the map shows without an answer of the overview', () => {
    const levels = getKeyLevels(
      [
        location('a', 1, 'low.svg'),
        location('b', 3, 'extreme.svg'),
        location('c'),
      ],
      undefined,
      iconUrl,
    )
    expect(crossed(levels)).toEqual([
      [3, undefined],
      [1, undefined],
    ])
    expect(levels.every(({ isListed }) => !isListed)).toBe(true)
    expect(levels[0].marks[0].icon).toBe('icons/extreme.svg')
  })

  it('adds a crossing of the map that the overview does not list', () => {
    const levels = getKeyLevels(
      [location('a', 2, 'high.svg'), location('b', 4, 'extreme.svg')],
      source([crossing('c', 'low', 1)]),
      iconUrl,
    )
    expect(crossed(levels)).toEqual([
      [4, undefined],
      // Not "0 locations" for a level that is on the map
      ['High', undefined],
      ['Low', 1],
    ])
  })

  it('has no counts when FEWS did not say which locations cross', () => {
    const levels = getKeyLevels(
      [location('a', 1, 'low.svg')],
      source([], false),
      iconUrl,
    )
    expect(crossed(levels)).toEqual([['Low', undefined]])
  })

  it('has an icon per kind of location, that of most first', () => {
    const [, low] = getKeyLevels(
      [
        location('a', 1, 'low-weir.svg', 'weir.svg'),
        location('b', 1, 'low.svg'),
        location('c', 1, 'low.svg'),
        location('d', 1, undefined, 'mill.svg'),
      ],
      source(['a', 'b', 'c', 'd'].map((id) => crossing(id, 'low', 1))),
      iconUrl,
    )
    expect(low.marks.map(({ icon }) => icon)).toEqual([
      'icons/low.svg',
      'icons/low-weir.svg',
      undefined,
    ])
    expect(low.marks[1].kindIds).toEqual([
      '__point_location_group__:"weir.svg"',
    ])
  })

  it('has no levels where nothing is crossed or configured', () => {
    expect(getKeyLevels([location('a')], undefined, iconUrl)).toEqual([])
  })

  it('takes the level with the icon of the map from two of equal severity', () => {
    const twin = {
      id: 'twin',
      name: 'Twin',
      severity: 2,
      icon: 'icons/twin.svg',
      locationCount: 0,
    }
    const of = source([{ ...crossing('a', 'high', 2), icon: 'icons/high.svg' }])
    const levels = getKeyLevels(
      [location('a', 2, 'twin.svg')],
      { ...of, levels: [...of.levels, twin] },
      iconUrl,
    )
    const marks = (id: string) => levels.find((l) => l.id === id)!.marks[0].icon
    expect(marks('high')).toBe('icons/high.svg')
    expect(marks('twin')).toBe('icons/twin.svg')
  })
})
