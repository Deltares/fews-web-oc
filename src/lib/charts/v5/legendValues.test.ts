import { describe, expect, it } from 'vitest'
import type { ChartSeries } from '@/lib/charts/types/ChartSeries'
import type { Series } from '@/lib/timeseries/timeSeries'
import type { MarkSource } from './chartMarks'
import { getLegendValue, getValueRoom, getValueDigits } from './legendValues'

function source(
  values: [time: number, value: number | null][],
  type: ChartSeries['type'] = 'line',
): MarkSource {
  return {
    item: { type, options: { y: { axisIndex: 0 } } } as ChartSeries,
    resources: [
      {
        data: values.map(([x, y]) => ({ x: new Date(x), y, flag: '0' })),
      } as Series,
    ],
  }
}

const sources: Record<string, MarkSource> = {
  level: source([
    [10, 1.234],
    [20, -10.5],
    [30, 2],
  ]),
  late: source([
    [15, null],
    [25, 7],
  ]),
  gap: source([
    [0, 1],
    [10, 2],
    [20, null],
    [30, null],
    [40, 5],
    [50, 6],
  ]),
  irregular: source([
    [0, 1],
    [3, 2],
    [20, 3],
    [21, 4],
  ]),
  empty: source([]),
  bar: source([[10, 1]], 'bar'),
}
const getSource = (id: string) => sources[id]
const getDigits = () => 1

const value = (ids: string[], time: number) =>
  getLegendValue(ids, { time, getSource, getDigits })

describe('getLegendValue', () => {
  it('has the value at the time, or the next one like the plot', () => {
    expect(value(['level'], 20)).toEqual({ state: 'value', text: '-10.5' })
    expect(value(['level'], 12)).toEqual({ state: 'value', text: '-10.5' })
    expect(value(['irregular'], 2)).toEqual({ state: 'value', text: '2.0' })
  })

  it('says when a series ended', () => {
    expect(value(['level'], 31)).toEqual({ state: 'ended', time: 30 })
  })

  it('says when a series starts, not its first value', () => {
    expect(value(['late'], 24)).toEqual({ state: 'notStarted', time: 25 })
    expect(value(['late'], 25)).toEqual({ state: 'value', text: '7.0' })
  })

  it('says that there is no value in a gap or without data', () => {
    expect(value(['gap'], 25)).toEqual({ state: 'missing' })
    expect(value(['empty'], 15)).toEqual({ state: 'missing' })
    expect(value(['unknown'], 15)).toBeUndefined()
  })

  it('combines the marks of one item', () => {
    expect(value(['level', 'late'], 20)).toEqual({
      state: 'value',
      text: '-10.5',
    })
    expect(value(['level', 'late'], 5)).toEqual({
      state: 'notStarted',
      time: 10,
    })
    expect(value(['level', 'late'], 50)).toEqual({ state: 'ended', time: 30 })
    expect(value(['bar', 'late'], 20)).toEqual({ state: 'missing' })
  })
})

describe('getValueRoom', () => {
  const room = (ids: string[]) => getValueRoom(ids, { getSource, getDigits })

  it('has room for the lowest and highest value, or for the dash', () => {
    expect(room(['level'])).toEqual([['–', '-00.0', '0.0']])
    expect(room(['empty'])).toEqual([['–']])
    expect(room(['unknown'])).toEqual([])
  })

  it('has room for the values of all marks of an item', () => {
    expect(room(['level', 'late'])).toEqual([
      ['–', '-00.0', '0.0'],
      [' / '],
      ['–', '0.0'],
    ])
  })
})

describe('getValueDigits', () => {
  it('follows the visible range', () => {
    expect(getValueDigits([0, 1])).toBe(2)
    expect(getValueDigits([0, 1000])).toBe(0)
    expect(getValueDigits([3, 3])).toBe(2)
  })
})
