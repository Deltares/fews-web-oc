import { describe, expect, it } from 'vitest'
import {
  countDecimals,
  emptyColumnFormat,
  formatColumnValue,
  getColumnPadding,
  getColumnFormat,
  maxColumnDecimals,
} from './columnFormat'
import type { TableData, TableSeriesData } from './tableData'

function rows(...data: Partial<TableSeriesData>[]): TableData[] {
  return data.map((datum, index) => ({ date: new Date(index), a: datum }))
}

describe('countDecimals', () => {
  it('counts the decimals a value is written with', () => {
    expect(countDecimals(12)).toBe(0)
    expect(countDecimals(-0.5)).toBe(1)
    expect(countDecimals(7.039)).toBe(3)
    expect(countDecimals(0.000001)).toBe(6)
  })

  it('has no count for exponent notation', () => {
    expect(countDecimals(1e-7)).toBeUndefined()
    expect(countDecimals(1.5e21)).toBeUndefined()
  })

  it('has no count for the noise of a calculation', () => {
    expect(countDecimals(0.1 + 0.2)).toBeUndefined()
    expect(countDecimals(1.0000001)).toBeUndefined()
    expect(countDecimals(1.0000001, 7)).toBe(7)
  })
})

describe('formatColumnValue', () => {
  it('pads with zeros to the decimals of the column', () => {
    expect(formatColumnValue(6.4, 3)).toBe('6.400')
    expect(formatColumnValue(-1.3, 3)).toBe('-1.300')
    expect(formatColumnValue(7, 2)).toBe('7.00')
    expect(formatColumnValue(0, 1)).toBe('0.0')
    expect(formatColumnValue(7.039, 3)).toBe('7.039')
    expect(formatColumnValue(12, 0)).toBe('12')
  })

  it('never rounds decimals away', () => {
    expect(formatColumnValue(7.0394, 2)).toBe('7.0394')
    expect(formatColumnValue(0.999999, 1)).toBe('0.999999')
  })

  it('shows noise and exponent notation as they are', () => {
    expect(formatColumnValue(0.1 + 0.2, 3)).toBe('0.30000000000000004')
    expect(formatColumnValue(1e-7, 3)).toBe('1e-7')
    expect(formatColumnValue(1.5e21, 3)).toBe('1.5e+21')
    expect(formatColumnValue(Infinity, 3)).toBe('Infinity')
  })
})

describe('getColumnFormat', () => {
  it('takes the most decimals of the loaded values', () => {
    const format = getColumnFormat(
      rows({ y: -1.3 }, { y: -1.301 }, { y: 12 }, { y: null }),
      'a',
    )
    expect(format.decimals).toBe(3)
    // "-1.301" and "12.000"
    expect(format.valueLength).toBe(6)
  })

  it('leaves noise out of the decimals but gives it room', () => {
    const format = getColumnFormat(rows({ y: 0.5 }, { y: 0.1 + 0.2 }), 'a')
    expect(format.decimals).toBe(1)
    expect(format.valueLength).toBe('0.30000000000000004'.length)
  })

  it('caps the decimals at the limit', () => {
    const format = getColumnFormat(rows({ y: 0.1234567 }, { y: 0.12 }), 'a')
    expect(format.decimals).toBe(2)
    expect(format.decimals).toBeLessThanOrEqual(maxColumnDecimals)
  })

  it('grows with more rows but does not shrink', () => {
    const first = getColumnFormat(rows({ y: 1.25 }, { y: 100.5 }), 'a')
    expect(first).toMatchObject({ decimals: 2, valueLength: 6 })

    const fewer = getColumnFormat(rows({ y: 1 }), 'a', first)
    expect(fewer).toMatchObject({ decimals: 2, valueLength: 6 })

    // 100.5 is still loaded: with four decimals it is "100.5000"
    const more = getColumnFormat(rows({ y: 1.2345 }), 'a', fewer)
    expect(more).toMatchObject({ decimals: 4, valueLength: 8 })
  })

  it('counts the marks that need room next to a value', () => {
    expect(getColumnFormat(rows({ y: 1 }), 'a').markCount).toBe(0)
    expect(
      getColumnFormat(
        rows(
          { y: 1, flagQuality: 'DOUBTFUL' },
          // A comment is a corner of the cell and needs no room
          { y: 2, flagQuality: 'UNRELIABLE', comment: 'checked' },
          { y: null, flagQuality: 'UNRELIABLE' },
        ),
        'a',
      ).markCount,
    ).toBe(1)
    // The shape of a flag and the pencil of a change by a user
    expect(
      getColumnFormat(
        rows({ y: 2, flagQuality: 'UNRELIABLE', user: 'me' }),
        'a',
      ).markCount,
    ).toBe(2)
    expect(getColumnFormat(rows({ y: 2, user: 'me' }), 'a').markCount).toBe(1)
    // Without a value: no quality mark, a pencil for a user
    const empty = {
      y: null,
      flagQuality: 'UNRELIABLE',
      flagOrigin: 'CORRECTED',
    } as const
    expect(getColumnFormat(rows(empty), 'a').markCount).toBe(0)
    expect(
      getColumnFormat(rows({ ...empty, comment: 'removed' }), 'a').markCount,
    ).toBe(0)
    expect(
      getColumnFormat(rows({ ...empty, comment: 'removed', user: 'me' }), 'a')
        .markCount,
    ).toBe(1)
  })

  it('handles a series without data', () => {
    expect(getColumnFormat([], 'a')).toEqual(emptyColumnFormat)
    expect(
      getColumnFormat([{ date: new Date(0) }, { date: new Date(1) }], 'a'),
    ).toEqual(emptyColumnFormat)
  })
})

describe('getColumnPadding', () => {
  it('is what a value gets after it to have the decimals of its column', () => {
    expect(getColumnPadding(6, 3)).toBe('.000')
    expect(getColumnPadding(6.4, 3)).toBe('00')
    expect(getColumnPadding(6.425, 3)).toBe('')
  })

  it('is empty for a value that is shown as it is', () => {
    expect(getColumnPadding(1e-7, 3)).toBe('')
    expect(getColumnPadding(0.1 + 0.2, 3)).toBe('')
  })
})
