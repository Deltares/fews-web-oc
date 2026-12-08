import { describe, expect, it } from 'vitest'
import { withThresholds } from '@/services/useTimeSeries'

describe('withThresholds', () => {
  it('adds showThresholds to a request with existing parameters', () => {
    expect(
      withThresholds('/timeseries?documentVersion=1.34&showProducts=true'),
    ).toBe(
      '/timeseries?documentVersion=1.34&showProducts=true&showThresholds=true',
    )
  })

  it('replaces an existing showThresholds value and preserves a request fragment', () => {
    expect(withThresholds('/timeseries?showThresholds=false#request-key')).toBe(
      '/timeseries?showThresholds=true#request-key',
    )
  })
})
