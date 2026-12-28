import { describe, expect, it } from 'vite-plus/test'
import type { ChartSeries } from '@/lib/charts/types/ChartSeries'
import type { Series } from '@/lib/timeseries/timeSeries'
import { createTableHeaders } from './createTableHeaders'

function series(id: string, name: string, unit = 'm'): ChartSeries {
  return {
    id,
    name,
    unit,
    dataResources: [id],
    type: 'line',
    options: {},
    style: { stroke: 'red' },
  } as ChartSeries
}

describe('createTableHeaders', () => {
  it('has no headers without a configuration', () => {
    expect(createTableHeaders(undefined, ['a'], true)).toEqual([])
  })

  it('starts with the date', () => {
    expect(createTableHeaders([], [], true)).toEqual([
      { key: 'date', title: 'Date', editable: false, sortable: true },
    ])
  })

  it('gives series that share the start of their name a group', () => {
    const headers = createTableHeaders(
      [
        series('a', 'Level North [1] Forecast'),
        series('b', 'Level South [1] Forecast'),
        series('c', 'Rainfall', 'mm'),
        series('d', 'Flow North', 'm3/s'),
        series('e', 'Flow South', 'm3/s'),
      ],
      ['a', 'b', 'c', 'd', 'e'],
      false,
    ).slice(1)

    expect(headers.map((header) => header.title)).toEqual([
      'North Forecast',
      'South Forecast',
      'Rainfall [mm]',
      'North',
      'South',
    ])
    expect(headers.map((header) => header.group?.label)).toEqual([
      'Level [m]',
      'Level [m]',
      undefined,
      'Flow [m3/s]',
      'Flow [m3/s]',
    ])
    expect(headers[0].group?.id).toBe(headers[1].group?.id)
    expect(headers[0].group?.id).not.toBe(headers[3].group?.id)
    expect(headers[0].fullName).toBe('Level North [1] Forecast [m]')
    expect(headers[0].color).toBe('red')
    // A line where a group starts or has ended, not before the first column
    expect(headers.map((header) => header.startsGroup)).toEqual([
      false,
      false,
      true,
      true,
      false,
    ])
  })

  it('has no lines between series that stand alone', () => {
    const headers = createTableHeaders(
      [series('a', 'Rainfall', 'mm'), series('b', 'Discharge', 'm3/s')],
      ['a', 'b'],
      false,
    ).slice(1)
    expect(headers.map((header) => header.startsGroup)).toEqual([false, false])
    expect(headers.map((header) => header.group)).toEqual([
      undefined,
      undefined,
    ])
  })

  it('follows the order of the ids and skips unknown ones', () => {
    const headers = createTableHeaders(
      [series('a', 'Rainfall'), series('b', 'Discharge')],
      ['b', 'missing', 'a'],
      false,
    )
    expect(headers.map((header) => header.key)).toEqual(['date', 'b', 'a'])
  })

  it('names a series without a name by its id', () => {
    const headers = createTableHeaders(
      [series('first', '', ''), series('second', ' ', '')],
      ['first', 'second'],
      false,
    ).slice(1)
    expect(headers.map((header) => header.title)).toEqual(['first', 'second'])
  })

  it('calls a series without a name after the header of its time series', () => {
    const resources = {
      a: { header: { name: 'H.obs' } },
    } as unknown as Record<string, Series>
    const headers = createTableHeaders(
      [series('a', '', ''), series('b', '', '')],
      ['a', 'b'],
      false,
      resources,
    )

    // Without that too, its id: a column is never without a header
    expect(headers.slice(1).map((header) => header.title)).toEqual([
      'H.obs',
      'b',
    ])
  })

  describe('units from the loaded time series', () => {
    const loaded = (unit: string) => ({ header: { unit } }) as unknown as Series
    const config = [
      series('a', 'Level North', ''),
      series('b', 'Level South', ''),
      series('c', 'Rainfall', ''),
    ]
    const ids = ['a', 'b', 'c']
    const texts = (resources: Record<string, Series>, isLoading: boolean) =>
      createTableHeaders(config, ids, false, resources, isLoading)
        .slice(1)
        .map((header) => [header.group?.label, header.fullName])

    it('shows the unit of the time series in the group and the full name', () => {
      expect(
        texts({ a: loaded('m'), b: loaded('m'), c: loaded('mm') }, false),
      ).toEqual([
        ['Level [m]', 'Level North [m]'],
        ['Level [m]', 'Level South [m]'],
        [undefined, 'Rainfall [mm]'],
      ])
    })

    it('has no brackets for a series without a unit', () => {
      const headers = texts(
        { a: loaded('-'), b: loaded('-'), c: loaded('') },
        false,
      )
      expect(headers.map(([group]) => group)).toEqual([
        'Level',
        'Level',
        undefined,
      ])
      expect(headers.flat().join(' ')).not.toContain('[')
    })

    it('keeps a group together while one of its series is still loading', () => {
      expect(texts({ a: loaded('m') }, true).map(([group]) => group)).toEqual([
        'Level [m]',
        'Level [m]',
        undefined,
      ])
      // The series next to it has another name: its unit says nothing here
      expect(texts({ c: loaded('mm') }, true).map(([group]) => group)).toEqual([
        'Level',
        'Level',
        undefined,
      ])
    })

    it('never puts series with different units in one group', () => {
      expect(
        texts({ a: loaded('m'), b: loaded('cm') }, true).map(
          ([group]) => group,
        ),
      ).toEqual([undefined, undefined, undefined])
    })

    it('takes a missing time series as no unit after the first load', () => {
      expect(texts({ a: loaded('m') }, false).map(([group]) => group)).toEqual([
        undefined,
        undefined,
        undefined,
      ])
    })
  })
})
