import { describe, expect, it } from 'vitest'
import type { Series } from '@/lib/timeseries/timeSeries'
import { getSeriesName } from './seriesHeaderName'

function resource(name?: string, requestKey?: string) {
  return {
    header: { name },
    ensemble: requestKey ? { requestKey } : undefined,
  } as unknown as Series
}

describe('getSeriesName', () => {
  it('is the configured name when there is one', () => {
    expect(
      getSeriesName(
        { name: ' Level North ', dataResources: ['a'] },
        { a: resource('H.obs') },
      ),
    ).toBe('Level North')
  })

  it('is the name of the time series header without a configured name', () => {
    expect(
      getSeriesName(
        { name: '', dataResources: ['a'] },
        { a: resource('H.obs') },
      ),
    ).toBe('H.obs')
  })

  it('finds the header of an ensemble by the key of its request', () => {
    expect(
      getSeriesName(
        { name: ' ', dataResources: ['request'] },
        { 'request-member-1': resource('H.sim', 'request') },
      ),
    ).toBe('H.sim')
  })

  it('is empty without a name and without a header', () => {
    expect(getSeriesName({ name: '', dataResources: ['a'] }, {})).toBe('')
    expect(getSeriesName({ name: '', dataResources: ['a'] }, undefined)).toBe(
      '',
    )
    expect(
      getSeriesName({ name: '', dataResources: ['a'] }, { a: resource() }),
    ).toBe('')
  })
})
