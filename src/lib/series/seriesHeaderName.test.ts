import { describe, expect, it } from 'vite-plus/test'
import type { Series } from '@/lib/timeseries/timeSeries'
import {
  createSeriesLookup,
  findSeriesUnit,
  getSeriesName,
  getSeriesUnit,
} from './seriesHeaderName'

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

function withUnit(unit?: string, requestKey?: string) {
  return {
    header: { unit },
    ensemble: requestKey ? { requestKey } : undefined,
  } as unknown as Series
}

describe('getSeriesUnit', () => {
  it('is the unit in the header of the time series', () => {
    expect(
      getSeriesUnit({ unit: '', dataResources: ['a'] }, { a: withUnit('m') }),
    ).toBe('m')
  })

  it('is the configured unit when there is one', () => {
    expect(
      getSeriesUnit(
        { unit: ' cm ', dataResources: ['a'] },
        { a: withUnit('m') },
      ),
    ).toBe('cm')
  })

  it('finds the time series of an ensemble member by its request', () => {
    expect(
      getSeriesUnit(
        { unit: '', dataResources: ['a'] },
        { 'a[3]': withUnit('m3/s', 'a') },
      ),
    ).toBe('m3/s')
  })

  it.each([['-'], [' - '], [''], [undefined]])(
    'is empty for a parameter without a unit: %j',
    (unit) => {
      expect(
        getSeriesUnit(
          { unit: '', dataResources: ['a'] },
          { a: withUnit(unit) },
        ),
      ).toBe('')
    },
  )

  it('is empty while the time series is not loaded', () => {
    expect(getSeriesUnit({ unit: '', dataResources: ['a'] }, {})).toBe('')
    expect(getSeriesUnit({ unit: '', dataResources: ['a'] }, undefined)).toBe(
      '',
    )
  })
})

describe('findSeriesUnit', () => {
  it('is that of the first loaded one for an area between two series', () => {
    const item = { unit: '', dataResources: ['a', 'b'] }
    const [a, b] = [withUnit('m'), withUnit('ft')]
    expect(findSeriesUnit(item, { a, b })).toBe('m')
    expect(findSeriesUnit(item, { b })).toBe('ft')
    expect(findSeriesUnit(item, {})).toBeUndefined()
  })

  it('tells a unit that is not known yet from no unit', () => {
    const item = { unit: '', dataResources: ['a'] }
    expect(findSeriesUnit(item, {})).toBeUndefined()
    expect(findSeriesUnit(item, { a: withUnit('-') })).toBe('')
  })

  it('knows a configured unit without the time series', () => {
    expect(findSeriesUnit({ unit: 'm', dataResources: ['a'] }, {})).toBe('m')
  })
})

describe('createSeriesLookup', () => {
  const resources = {
    a: withUnit('m'),
    'b[0]': withUnit('cm', 'b'),
    'b[1]': withUnit('mm', 'b'),
  }

  it('finds a time series by the key of its request', () => {
    const lookup = createSeriesLookup(resources)
    expect(lookup({ dataResources: ['a'] })).toBe(resources.a)
  })

  it('finds the first member of an ensemble by its request', () => {
    const lookup = createSeriesLookup(resources)
    expect(lookup({ dataResources: ['b'] })).toBe(resources['b[0]'])
  })

  it('finds nothing for a series that is not loaded, or without series', () => {
    expect(createSeriesLookup(resources)({ dataResources: ['c'] })).toBe(
      undefined,
    )
    expect(createSeriesLookup(undefined)({ dataResources: ['a'] })).toBe(
      undefined,
    )
  })

  it('gives the same names and units as the series themselves', () => {
    const lookup = createSeriesLookup(resources)
    for (const key of ['a', 'b', 'c']) {
      const item = { name: '', unit: '', dataResources: [key] }
      expect(getSeriesUnit(item, lookup)).toBe(getSeriesUnit(item, resources))
      expect(findSeriesUnit(item, lookup)).toBe(findSeriesUnit(item, resources))
      expect(getSeriesName(item, lookup)).toBe(getSeriesName(item, resources))
    }
  })
})
