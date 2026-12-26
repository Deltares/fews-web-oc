import { describe, expect, it } from 'vitest'
import { overviewClearsOthers, type OverviewState } from './mapCrossings'

const complete: OverviewState = {
  knowsCrossings: true,
  isEachOnMap: true,
  isLocationsComplete: true,
  isStale: false,
  locationsAnsweredAt: 1,
  overviewAnsweredAt: 2,
}

describe('overviewClearsOthers', () => {
  it.each<[string, Partial<OverviewState>, boolean]>([
    ['with all there', {}, true],
    ['loading, failed or a count only', { knowsCrossings: false }, false],
    ['an id the map does not have', { isEachOnMap: false }, false],
    ['locations loading or failed', { isLocationsComplete: false }, false],
    ['stale, with older locations', { isStale: true }, true],
    ['newer locations', { locationsAnsweredAt: 3 }, true],
    [
      'stale and newer locations',
      { isStale: true, locationsAnsweredAt: 3 },
      false,
    ],
  ])('%s', (_name, change, expected) => {
    expect(overviewClearsOthers({ ...complete, ...change })).toBe(expected)
  })
})
