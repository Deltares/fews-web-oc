import { beforeAll, describe, expect, it } from 'vitest'
import {
  getExceededTop,
  getLegendHeading,
  headingText,
  getOutsideSwatches,
} from '@/lib/legend/legendInfo'
import { i18n, loadLocale } from '@/plugins/i18n'

const t = (key: string, named: Record<string, unknown> = {}) =>
  i18n.global.t(key, named)

beforeAll(() => loadLocale('en-GB'))

const scale = [
  { lowerValue: 0, color: '#ffffff', label: '>= 0 mm' },
  { lowerValue: 30, color: '#8e35ef', label: '>= 30 mm' },
]

describe('the first line of the legend', () => {
  const heading = (type: string, label: string, startDate?: string) =>
    headingText(
      getLegendHeading(
        {
          quantity: 'Precipitation',
          unit: 'mm',
          aggregation: { type, label, startDate },
        },
        t,
      ),
    )

  it('says the sum over a period only for an accumulation', () => {
    expect(heading('Accumulation', '1 day')).toBe(
      'Precipitation · sum over 1 d · mm',
    )
    expect(heading('Average', '15 minute')).toBe(
      'Precipitation · average over 15 min · mm',
    )
    expect(heading('unknown', '1 day')).toBe('Precipitation · mm')
  })

  it('says from when a sum to the shown time counts', () => {
    expect(heading('Accumulation', 'to Display Time', '01:00')).toBe(
      'Precipitation · sum from 01:00 · mm',
    )
    expect(heading('Accumulation', 'to Display Time')).toBe(
      'Precipitation · mm',
    )
  })

  it('leaves out what is not known', () => {
    expect(getLegendHeading({ quantity: 'Depth' }, t)).toEqual({
      quantity: 'Depth',
      details: '',
    })
  })
})

describe('the colours outside the list', () => {
  it('shows only visible colours that FEWS sends', () => {
    expect(
      getOutsideSwatches(
        scale,
        {
          missingValueColor: '#736F6E7F',
          belowRangeColor: '#00000000',
          aboveRangeColor: '#000000',
        },
        t,
      ),
    ).toEqual([
      { color: '#736F6E7F', label: 'No data' },
      { color: '#000000', label: 'Above 30' },
    ])
    expect(getOutsideSwatches(scale, {}, t)).toEqual([])
  })

  it('leaves out what the list has already', () => {
    const listed = [
      { lowerValue: -1, color: '#736f6e', label: 'no data' },
      ...scale,
    ]
    expect(
      getOutsideSwatches(
        listed,
        { missingValueColor: '#999999', aboveRangeColor: '#8E35EF' },
        t,
      ),
    ).toEqual([])
  })
})

describe('values above the scale', () => {
  it('gives the top that is exceeded', () => {
    expect(getExceededTop(scale, 31)).toBe(30)
    expect(getExceededTop(scale, 30)).toBeUndefined()
    expect(getExceededTop(scale, null)).toBeUndefined()
  })

  it('says nothing for named classes', () => {
    const classes = [{ lowerValue: 0, color: '#000000', label: 'Dry soil' }]
    expect(getExceededTop(classes, 5)).toBeUndefined()
  })
})
