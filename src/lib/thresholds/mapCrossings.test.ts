import type { Location } from '@deltares/fews-pi-requests'
import { describe, expect, it } from 'vite-plus/test'
import type { Crossing } from './model'
import {
  applyCrossingsToFeatures,
  locationsOfLevels,
  overviewClearsOthers,
  type OverviewState,
} from './mapCrossings'

const complete: OverviewState = {
  knowsCrossings: true,
  isEachOnMap: true,
  isLocationsComplete: true,
}

describe('overviewClearsOthers', () => {
  it.each<[string, Partial<OverviewState>, boolean]>([
    ['with all there', {}, true],
    ['loading, failed or a count only', { knowsCrossings: false }, false],
    ['an id the map does not have', { isEachOnMap: false }, false],
    ['locations loading or failed', { isLocationsComplete: false }, false],
  ])('%s', (_name, change, expected) => {
    expect(overviewClearsOthers({ ...complete, ...change })).toBe(expected)
  })
})

describe('a location answered after a stale overview', () => {
  const severityOf = { low: 1, high: 2 }
  type Level = keyof typeof severityOf

  const feature = (level?: Level) => ({
    type: 'Feature' as const,
    geometry: { type: 'Point' as const, coordinates: [5, 52] },
    properties: {
      locationId: 'a',
      ...(level && {
        thresholdSeverity: severityOf[level],
        thresholdIconName: `${level}.svg`,
      }),
    } as Location,
  })

  it.each<[Level | undefined, Level | undefined, Level | undefined]>([
    [undefined, undefined, undefined],
    ['high', undefined, 'high'],
    [undefined, 'high', 'high'],
    ['high', 'low', 'high'],
    ['low', 'high', 'high'],
    ['low', 'low', 'low'],
  ])('locations %s, overview %s: %s', (own, listed, expected) => {
    const crossings = listed
      ? [
          {
            locationId: 'a',
            levelId: listed,
            severity: severityOf[listed],
            iconName: `${listed}.svg`,
          } as Crossing,
        ]
      : []

    const features = applyCrossingsToFeatures(
      [feature(own)],
      crossings,
      true,
      undefined,
      undefined,
      () => true,
    )

    expect(features[0].properties.thresholdIconName).toBe(
      expected && `${expected}.svg`,
    )
    // The level filter has the location for the level the map shows
    if (expected) {
      const level = { id: expected, severity: severityOf[expected] }
      expect(locationsOfLevels(features, crossings, [level])).toEqual(['a'])
    }
  })
})
