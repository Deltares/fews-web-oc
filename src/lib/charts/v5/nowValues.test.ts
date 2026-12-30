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

const getValue = (...series: TestSeries[]) => getValueAt(NOW, ...series)

function getValueAt(now: number, ...series: TestSeries[]) {
  const sources = series.map(getSource)
  return getNowValue(
    series.map((_, index) => `${index}`),
    {
      now,
      getSource: (id) => sources[Number(id)],
      getBars: () => undefined,
      getDigits: () => 1,
      formatNumber: (value, digits) => value.toFixed(digits),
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

  describe('says "now" for half a time step', () => {
    const MINUTE = 60_000
    const values = (step: number): TestSeries => ({
      values: [-2, -1, 0, 1, 2].map((index) => [index * step, index + 3]),
    })
    const at = (series: TestSeries, minutes: number) => {
      const value = getValueAt(toTime(0) + minutes * MINUTE, series)
      return value?.state === 'value' && [value.text, value.says]
    }

    it.each([
      [0, '3.0', 'now'],
      [30, '3.0', 'now'],
      [31, '3.0', 'time'],
      [54, '3.0', 'time'],
      // The next value is only minutes ahead
      [55, '4.0', 'now'],
    ])('of an hourly series, %i minutes later', (minutes, text, says) => {
      expect(at(values(1), minutes)).toEqual([text, says])
    })

    it('never of a value that is far ahead, or long before', () => {
      // 40 minutes before the next one
      expect(at(values(3), 140)).toEqual(['3.0', 'time'])
      expect(at(values(3), 60)).toEqual(['3.0', 'now'])
      expect(at(values(3), 61)).toEqual(['3.0', 'time'])
      expect(at(values(24), 61)).toEqual(['3.0', 'time'])
    })

    it('has the last value before one that is missing', () => {
      const missing: TestSeries = {
        values: [
          [-1, 1],
          [0, null],
          [1, 3],
        ],
      }
      expect(at(missing, 20)).toEqual(['1.0', 'time'])
    })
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
  ])('has nothing for %s', (_name, series) => {
    expect(getValue(series)).toBeUndefined()
  })

  it('has the forecast of a name that is of measurements too', () => {
    expect(getValue(ended, goesOn)).toMatchObject({ text: '2.0', says: 'now' })
  })

  it('has the values of all marks of an entry, but only of one time', () => {
    expect(getValue(goesOn, { ...goesOn })).toMatchObject({ says: 'now' })
    expect(getValue(goesOn, { ...goesOn, type: 'bar' })).toBeUndefined()
  })
})
