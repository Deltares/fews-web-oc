import { beforeAll, describe, expect, it } from 'vite-plus/test'
import {
  findClass,
  getBarPosition,
  getExceededTop,
  getLegendHeading,
  headingText,
  getOutsideSwatches,
  hasOtherLabelScale,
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

// White for 0 and for no data: without the swatch missing data reads as dry
it('keeps "No data" when only its colour is in the list', () => {
  expect(
    getOutsideSwatches(scale, { missingValueColor: '#FFFFFF' }, t),
  ).toEqual([{ color: '#FFFFFF', label: 'No data' }])
})

it('does not count a class for no data as the lowest value', () => {
  const listed = [
    { lowerValue: -9999000, color: '#736f6e', label: 'No data' },
    ...scale,
  ]
  expect(getOutsideSwatches(listed, { belowRangeColor: '#000000' }, t)).toEqual(
    [{ color: '#000000', label: 'Below 0' }],
  )
})

// Values per 15 minutes under labels in mm/hr
const otherScale = [
  { lowerValue: 0, color: '#ffffff', label: '0' },
  { lowerValue: 25, color: '#aa44aa', label: '>= 100' },
]

it('knows labels that are of another scale than the values', () => {
  expect(hasOtherLabelScale(otherScale)).toBe(true)
  expect(hasOtherLabelScale(scale)).toBe(false)
  expect(
    hasOtherLabelScale([{ lowerValue: 0.1, color: '#000000', label: '0,1' }]),
  ).toBe(false)
  expect(
    hasOtherLabelScale([{ lowerValue: 1, color: '#000000', label: 'Dry' }]),
  ).toBe(false)
  expect(getExceededTop(otherScale, 26)).toBeUndefined()
})

it('reads the first number of a label', () => {
  const top = (lowerValue: number, label: string) => [
    { lowerValue, color: '#000000', label },
  ]
  expect(hasOtherLabelScale(top(15, '100 mm/15 min'))).toBe(true)
  for (const [value, label] of [
    [10, '10-20'],
    [1000, '1,000'],
    [1000, '1 000'],
    [0.125, '0.1'],
    [33.333, '33'],
    [-5, '\u22125'],
  ] as const) {
    expect(hasOtherLabelScale(top(value, label)), label).toBe(false)
  }
})

it('names no number of another scale outside the list', () => {
  const colours = {
    belowRangeColor: '#112233',
    aboveRangeColor: '#445566',
  }
  expect(getOutsideSwatches(otherScale, colours, t)).toEqual([
    { color: '#112233', label: 'Below the scale' },
    { color: '#445566', label: 'Above the scale' },
  ])
  // A list that ends in ">= 100" covers all that is above it
  const classes = otherScale.map((entry) => ({
    ...entry,
    colorSmoothing: false,
  }))
  expect(getOutsideSwatches(classes, colours, t)).toEqual([
    { color: '#112233', label: 'Below the scale' },
  ])
})

it('knows a class for no data in another language by value and colour', () => {
  const listed = [
    { lowerValue: -999, color: '#736f6e', label: 'Kein Wert' },
    ...scale,
  ]
  expect(
    getOutsideSwatches(
      listed,
      { missingValueColor: '#736F6E', belowRangeColor: '#000000' },
      t,
    ),
  ).toEqual([{ color: '#000000', label: 'Below 0' }])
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

describe('the mark of a value on the scale', () => {
  it('is between the evenly spaced values, and at the ends outside them', () => {
    const values = [0, 1, 5, 25]
    expect(getBarPosition(values, 1)).toBeCloseTo(1 / 3)
    expect(getBarPosition(values, 3)).toBeCloseTo(0.5)
    expect(getBarPosition(values, -2)).toBe(0)
    expect(getBarPosition(values, 40)).toBe(1)
    expect(getBarPosition([3], 3)).toBeUndefined()
  })

  it('is the class that the value is in, not one for no data', () => {
    const entry = (lowerValue: number, label: string) => ({
      lowerValue,
      label,
      color: '#0000ff',
    })
    const classes = [
      entry(-999, 'No data'),
      entry(0, '0'),
      entry(5, '20'),
      entry(25, '>= 100'),
    ]
    expect(findClass(classes, 7)?.label).toBe('20')
    expect(findClass(classes, 25)?.label).toBe('>= 100')
    expect(findClass(classes, -1)).toBeUndefined()
    expect(findClass(classes, undefined)).toBeUndefined()
  })
})
