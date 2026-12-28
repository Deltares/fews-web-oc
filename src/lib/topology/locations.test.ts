import type { Feature, FeatureCollection, Geometry } from 'geojson'
import type { Location } from '@deltares/fews-pi-requests'
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { fetchLocationsPerFilter, mergeLocations } from './locations'

const { getLocations } = vi.hoisted(() => ({
  getLocations: vi.fn(),
}))

vi.mock('../requests/transformRequest', () => ({
  createTransformRequestFn: () => undefined,
}))

vi.mock('@deltares/fews-pi-requests', () => ({
  DocumentFormat: { GEO_JSON: 'GEO_JSON' },
  PiWebserviceProvider: vi.fn(function () {
    return { getLocations }
  }),
}))

afterEach(() => {
  vi.clearAllMocks()
})

function feature(locationId: string): Feature<Geometry, Location> {
  return {
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [0, 0] },
    properties: { locationId } as Location,
  }
}

function collection(
  ...features: Feature<Geometry, Location>[]
): FeatureCollection<Geometry, Location> {
  return { type: 'FeatureCollection', features }
}

describe('fetchLocationsPerFilter', () => {
  it('gives no locations for a filter that failed', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    getLocations
      .mockRejectedValueOnce(new Error('no locations'))
      .mockResolvedValueOnce(collection(feature('a')))

    const result = await fetchLocationsPerFilter('base-url', ['x', 'y'])

    expect(result).toEqual([undefined, [feature('a')]])
  })
})

describe('mergeLocations', () => {
  const first = feature('shared')
  const unique = feature('unique')
  const second = feature('shared')

  it.each([
    ['the first of equally late answers', 1, 1, first],
    ['the first when it is later', 2, 1, first],
    ['the second when it is later', 1, 2, second],
  ])('takes a location once: %s', (_name, at, otherAt, expected) => {
    const { geojson, answeredAt } = mergeLocations([
      { features: [first, unique], answeredAt: at },
      undefined,
      { features: [second], answeredAt: otherAt },
    ])

    expect(geojson.features).toEqual([expected, unique])
    expect(geojson.features[0]).toBe(expected)
    expect(answeredAt.get('shared')).toBe(Math.max(at, otherAt))
    expect(answeredAt.get('unique')).toBe(at)
  })
})
