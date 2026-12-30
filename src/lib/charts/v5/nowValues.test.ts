import { describe, expect, it } from 'vite-plus/test'
import type { ChartSeries } from '@/lib/charts/types/ChartSeries'
import type { Series } from '@/lib/timeseries/timeSeries'
import type { MarkSource } from './chartMarks'
import { getNowValue } from './nowValues'

const HOUR = 3_600_000
const DAY = 24 * HOUR
const NOW = Date.UTC(2026, 11, 31, 14, 20)

interface TestSeries {
  /** In hours from the hour of now */
  values: [hour: number, value: number | null][]
  type?: ChartSeries['type']
  valueType?: string
  unit?: string
  isLoading?: boolean
}

const toTime = (hour: number) => Date.UTC(2026, 11, 31, 14) + hour * HOUR

function getSource({ values, type = 'line', valueType }: TestSeries) {
  return {
    item: { type, options: { y: { axisIndex: 0 } } } as ChartSeries,
    resources: [
      {
        header: { valueType: valueType ?? 'instantaneous' },
        data: values.map(([hour, y]) => ({
          x: new Date(toTime(hour)),
          y,
          flag: '0',
        })),
      } as unknown as Series,
    ],
    isLine: type === 'line',
  } satisfies MarkSource
}

function getValue(...series: TestSeries[]) {
  const sources = series.map(getSource)
  return getNowValue(
    series.map((_, index) => `${index}`),
    {
      now: NOW,
      getSource: (id) => sources[Number(id)],
      getBars: () => undefined,
      getDigits: () => 1,
      getUnit: (id) => series[Number(id)].unit ?? 'm',
      isLoaded: (source) => !series[sources.indexOf(source as never)].isLoading,
      isSameDay: (a, b) => Math.floor(a / DAY) === Math.floor(b / DAY),
    },
  )
}

const ended: TestSeries = {
  values: [
    [-6, 1],
    [-5, 2],
  ],
}
const goesOn: TestSeries = {
  values: [
    [-1, 1],
    [0, 2.04],
    [1, 3],
  ],
}

describe('getNowValue', () => {
  it('is of now when a value is near', () => {
    expect(getValue(goesOn)).toMatchObject({ text: '2.0', says: 'now' })
  })

  it('has the last value with its own time when the series ended', () => {
    expect(getValue(ended)).toMatchObject({
      text: '2.0',
      time: toTime(-5),
      says: 'time',
    })
  })

  it('also has the day of a value of another day', () => {
    const values: TestSeries['values'] = [
      [-40, 1],
      [-30, 2],
    ]
    expect(getValue({ values })).toMatchObject({
      time: toTime(-30),
      says: 'shortDateTime',
    })
  })

  it('has its own time too when the values are far apart', () => {
    const values: TestSeries['values'] = [
      [-30, 1],
      [-6, 2],
      [18, 3],
    ]
    const value = getValue({ values })
    expect(value).not.toMatchObject({ says: 'now' })
  })

  it('is not the last value while later ones can still load', () => {
    expect(getValue({ ...ended, isLoading: true })).toBeUndefined()
    expect(getValue({ ...goesOn, isLoading: true })).toMatchObject({
      says: 'now',
    })
  })

  it.each<[string, TestSeries]>([
    ['bars', { ...goesOn, type: 'bar' }],
    ['sums', { ...goesOn, valueType: 'accumulative', unit: 'mm' }],
    ['no values', { values: [] }],
    [
      'a series that starts later',
      {
        values: [
          [5, 1],
          [6, 2],
        ],
      },
    ],
    [
      'a missing value',
      {
        values: [
          [-1, 1],
          [0, null],
          [1, 3],
        ],
      },
    ],
  ])('has nothing for %s', (_name, series) => {
    expect(getValue(series)).toBeUndefined()
  })

  it('has the values of all marks of an entry, but only of one time', () => {
    expect(getValue(goesOn, { ...goesOn })).toMatchObject({ says: 'now' })
    expect(getValue(goesOn, { ...goesOn, type: 'bar' })).toBeUndefined()
  })
})
