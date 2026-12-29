import type { Header } from '@deltares/fews-pi-requests'
import { describe, expect, it } from 'vite-plus/test'
import { getSeriesIdentity, getSeriesPlace } from './seriesIdentity'

const header = (options: Partial<Header>) => ({
  identity: getSeriesIdentity({
    type: 'instantaneous',
    moduleInstanceId: 'forecast',
    locationId: 'north',
    parameterId: 'Q',
    qualifierId: ['b', 'a'],
    ...options,
  } as Header),
})

describe('getSeriesPlace', () => {
  it('is equal for a hindcast and a forecast of one location', () => {
    const place = getSeriesPlace(header({}))
    expect(getSeriesPlace(header({ moduleInstanceId: 'hindcast' }))).toBe(place)
    expect(getSeriesPlace(header({ locationId: 'south' }))).not.toBe(place)
    expect(getSeriesPlace(header({ parameterId: 'H' }))).not.toBe(place)
    expect(getSeriesPlace(header({ qualifierId: ['a'] }))).not.toBe(place)
  })

  it('is unknown before the series is loaded', () => {
    expect(getSeriesPlace(undefined)).toBeUndefined()
    expect(getSeriesPlace({})).toBeUndefined()
  })
})
