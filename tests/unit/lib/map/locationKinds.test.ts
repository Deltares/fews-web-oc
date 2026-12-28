import { describe, expect, it } from 'vite-plus/test'
import type { Location } from '@deltares/fews-pi-requests'
import type { Geometry } from 'geojson'
import {
  getLocationCategory,
  getLocationKinds,
  nameLocationKinds,
  takeFormerChoice,
} from '@/lib/map'

const point: Geometry = { type: 'Point', coordinates: [5, 52] }
const line: Geometry = { type: 'LineString', coordinates: [] }
const area: Geometry = { type: 'Polygon', coordinates: [] }

const texts = {
  other: 'Other',
  points: 'points',
  lines: 'lines',
  areas: 'areas',
}

type Properties = Partial<Location> & { iconLabel?: string }

function getKinds(...locations: [Geometry, Properties][]) {
  return getLocationKinds({
    type: 'FeatureCollection',
    features: locations.map(([geometry, properties], index) => ({
      type: 'Feature',
      geometry,
      properties: { locationId: `${index}`, ...properties } as Location,
    })),
  })
}

const getNames = (...locations: [Geometry, Properties][]) => [
  ...nameLocationKinds(getKinds(...locations), texts).values(),
]

describe('kinds of locations', () => {
  it('has one for all locations of a group, whatever level they cross', () => {
    const kinds = getKinds(
      [point, { iconName: 'gauge.svg', thresholdIconName: 'low.svg' }],
      [point, { iconName: 'gauge.svg', thresholdIconName: 'high.svg' }],
      [point, { iconName: 'gauge.svg' }],
    )
    expect(kinds).toHaveLength(1)
    expect(kinds[0]).toMatchObject({
      iconName: 'gauge.svg',
      geometry: 'points',
    })
  })

  it('puts those with an icon first, then sorts by name', () => {
    expect(
      getNames(
        [area, { iconLabel: 'Basins' }],
        [point, { iconName: 'b.svg', iconLabel: 'Weirs' }],
        [point, { iconName: 'a.svg', iconLabel: 'Gauges' }],
      ),
    ).toEqual(['Gauges', 'Weirs', 'Basins'])
  })

  it('has no kinds without locations', () => {
    expect(getKinds()).toEqual([])
  })

  it('tells lines and areas apart', () => {
    expect(getKinds([line, {}])[0].geometry).toBe('lines')
    expect(getKinds([area, {}])[0].geometry).toBe('areas')
  })

  it('never gives two kinds the same name', () => {
    expect(getNames([point, {}], [area, {}])).toEqual([
      'Other (areas)',
      'Other (points)',
    ])
    // File names that read the same
    const names = getNames(
      [point, { iconName: 'gauge.svg' }],
      [point, { iconName: 'gauge.png' }],
      [point, { iconName: 'x.svg', iconLabel: 'gauge (points)' }],
    )
    expect(new Set(names).size).toBe(3)
  })

  it('reads a file name as a name, and leaves a label as it is', () => {
    expect(getNames([point, { iconName: 'river_gauge.svg' }])).toEqual([
      'river gauge',
    ])
    const [kind] = getKinds([
      point,
      { iconName: 'river_gauge.svg', iconLabel: 'river_gauge.svg' },
    ])
    expect(kind.label).toBeUndefined()
    expect(
      getNames([point, { iconName: 'a.svg', iconLabel: 'St. Anna_1' }]),
    ).toEqual(['St. Anna_1'])
  })
})

describe('the choice from before the kinds', () => {
  const [gauges] = getKinds([point, { iconName: 'gauge.svg' }])

  it('has the kind off when each of its icons was off', () => {
    const { isOff, former } = takeFormerChoice(gauges, {
      known: ['gauge.svg-low.svg', 'gauge.svg-undefined', 'weir.svg-undefined'],
      selected: ['weir.svg-undefined'],
    })
    expect(isOff).toBe(true)
    expect(former).toEqual({
      known: ['weir.svg-undefined'],
      selected: ['weir.svg-undefined'],
    })
  })

  it('has the kind on when one of its icons was on', () => {
    expect(
      takeFormerChoice(gauges, {
        known: ['gauge.svg-low.svg', 'gauge.svg-undefined'],
        selected: ['gauge.svg-low.svg'],
      }).isOff,
    ).toBe(false)
  })

  it('has the kind on when it was not known', () => {
    expect(takeFormerChoice(gauges, { known: [], selected: [] }).isOff).toBe(
      false,
    )
  })

  it('knows an area by its present name', () => {
    const feature = {
      type: 'Feature' as const,
      geometry: area,
      properties: { locationId: 'a' } as Location,
    }
    const [basins] = getKinds([area, {}])
    const id = getLocationCategory(feature)
    expect(takeFormerChoice(basins, { known: [id], selected: [] }).isOff).toBe(
      true,
    )
  })
})
