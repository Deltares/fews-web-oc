import type { CrossSectionSample } from '@deltares/fews-web-oc-charts'
import { describe, expect, it } from 'vite-plus/test'
import type { ChartSeries } from '@/lib/charts/types/ChartSeries'
import type { Series } from '@/lib/timeseries/timeSeries'
import type { MarkSource } from './chartMarks'
import { getBarRows } from './barRows'
import { getLegendValue, getValueRoom, getValueDigits } from './legendValues'

type Values = [time: number, value: number | null][]

const resource = (values: Values, more: object = {}) =>
  ({
    data: values.map(([x, y]) => ({ x: new Date(x), y, flag: '0' })),
    ...more,
  }) as Series

function source(
  resources: Series[],
  type: ChartSeries['type'] = 'line',
): MarkSource {
  return {
    item: { type, options: { y: { axisIndex: 0 } } } as ChartSeries,
    resources,
    isLine: type === 'line',
  }
}

const level: Values = [
  [10, 1.234],
  [20, -10.5],
  [30, 2],
]
const bars: Values = [
  [10, 1],
  [20, 2],
  [30, null],
  [40, 4],
]
const member = { ensemble: { requestKey: 'e', memberId: '1' } }
const sources: Record<string, MarkSource> = {
  level: source([resource(level)]),
  late: source([
    resource([
      [15, null],
      [25, 7],
    ]),
  ]),
  empty: source([resource([])]),
  bar: source([resource(bars)], 'bar'),
  emptyBar: source([resource([[10, null]])], 'bar'),
  area: source([resource(level), resource(level)], 'area'),
  spread: {
    ...source([
      resource(bars, member),
      resource(
        [
          [10, 1],
          [20, 7],
        ],
        member,
      ),
    ]),
    isLine: false,
  },
  openArea: source([resource(level), resource(bars)], 'area'),
  ensemble: {
    ...source([resource(bars, member), resource(bars, member)]),
    isLine: false,
  },
}
const getSource = (id: string) => sources[id]
const getDigits = () => 1
const formatNumber = (value: number, digits?: number) =>
  digits === undefined ? `${value}` : value.toFixed(digits)
const getBars = (id: string) => {
  const { item, resources } = sources[id] ?? {}
  return item?.type === 'bar'
    ? getBarRows({ ...item, dataResources: ['0'] }, { 0: resources[0] })
    : undefined
}

const value = (ids: string[], time: number, samples: object[] = []) =>
  getLegendValue(ids, {
    time,
    getSource,
    getBars,
    getDigits,
    formatNumber,
    samples: new Map(
      (samples as CrossSectionSample[]).map((sample) => [sample.id, sample]),
    ),
  })

describe('getLegendValue', () => {
  it.each([
    [
      { state: 'value', x: 20, y: 1.23, value: '1.2' },
      { state: 'value', text: '1.2' },
    ],
    [
      { state: 'ended', x: 20, y: 1.23, value: '1.2' },
      { state: 'ended', time: 20 },
    ],
    [
      { state: 'notStarted', x: 20 },
      { state: 'notStarted', time: 20 },
    ],
    [{ state: 'gap' }, { state: 'missing' }],
  ])('says the same as the plot for a line: %o', (sample, expected) => {
    expect(value(['level'], 15, [{ id: 'level', ...sample }])).toEqual(expected)
  })

  it('has nothing for a line that the plot says nothing about', () => {
    expect(value(['level'], 20)).toBeUndefined()
    expect(value(['unknown'], 20)).toBeUndefined()
  })

  it('has the value of the bar that is drawn at the time', () => {
    expect(value(['bar'], 9)).toEqual({ state: 'notStarted', time: 10 })
    expect(value(['bar'], 10)).toEqual({ state: 'value', text: '1.0' })
    expect(value(['bar'], 11)).toEqual({ state: 'value', text: '2.0' })
    expect(value(['bar'], 20)).toEqual({ state: 'value', text: '2.0' })
    expect(value(['bar'], 21)).toEqual({ state: 'missing' })
    expect(value(['bar'], 30)).toEqual({ state: 'missing' })
    expect(value(['bar'], 31)).toEqual({ state: 'value', text: '4.0' })
    expect(value(['bar'], 40)).toEqual({ state: 'value', text: '4.0' })
    expect(value(['bar'], 41)).toEqual({ state: 'ended', time: 40 })
    expect(value(['emptyBar'], 10)).toEqual({ state: 'missing' })
  })

  it.each(['area', 'ensemble'])(
    'only says when an %s has no value, as it has not one value',
    (id) => {
      const last = id === 'area' ? 30 : 40
      expect(value([id], 9)).toEqual({ state: 'notStarted', time: 10 })
      expect(value([id], 20)).toBeUndefined()
      expect(value([id], last + 1)).toEqual({ state: 'ended', time: last })
    },
  )

  it('says that an ensemble has a gap when no member has a value', () => {
    expect(value(['ensemble'], 30)).toEqual({ state: 'missing' })
  })

  it('combines the marks of one item', () => {
    const both = (first: object, second: object) =>
      value(['level', 'late'], 20, [
        { id: 'level', ...first },
        { id: 'late', ...second },
      ])
    const ended = (x: number) => ({ state: 'ended', x })
    const notStarted = (x: number) => ({ state: 'notStarted', x })
    expect(both({ state: 'value', value: '1.0' }, notStarted(25))).toEqual({
      state: 'value',
      text: '1.0',
    })
    expect(both(notStarted(22), notStarted(25))).toEqual({
      state: 'notStarted',
      time: 22,
    })
    expect(both(ended(10), ended(15))).toEqual({ state: 'ended', time: 15 })
    expect(both(ended(10), notStarted(25))).toEqual({ state: 'missing' })
  })
})

describe('getLegendValue of the data, without what the plot has', () => {
  const read = (ids: string[], time: number) =>
    getLegendValue(ids, { time, getSource, getBars, getDigits, formatNumber })

  it('has the values of lines and bars', () => {
    expect(read(['level'], 9)).toEqual({ state: 'notStarted', time: 10 })
    expect(read(['level'], 12)).toEqual({
      state: 'value',
      text: '1.2',
      fullText: '1.234',
    })
    expect(read(['level'], 31)).toEqual({ state: 'ended', time: 30 })
    expect(read(['bar'], 11)).toEqual({
      state: 'value',
      text: '2.0',
      fullText: '2',
    })
    expect(read(['empty'], 11)).toEqual({ state: 'missing' })
    expect(read(['level', 'late'], 25)).toEqual({
      state: 'value',
      text: '-10.5 / 7.0',
      fullText: '-10.5 / 7',
    })
    expect(read(['unknown'], 11)).toBeUndefined()
  })

  it('has the time of a value of another minute', () => {
    const minute = 60_000
    const sparse: Values = [
      [0, 1.25],
      [60 * minute, 2],
      [120 * minute, 3],
    ]
    const own: Record<string, MarkSource> = {
      line: source([resource(sparse)]),
      bar: source([resource(sparse)], 'bar'),
      ensemble: source([resource(sparse, member), resource(sparse, member)]),
    }
    const readAt = (ids: string[], minutes: number) =>
      getLegendValue(ids, {
        time: minutes * minute,
        getSource: (id) => own[id],
        getBars: (id) =>
          id === 'bar'
            ? getBarRows(
                { ...own.bar.item, dataResources: ['0'] },
                { 0: own.bar.resources[0] },
              )
            : undefined,
        getDigits,
        formatNumber,
      })
    const two = { state: 'value', text: '2.0', fullText: '2' }
    expect(readAt(['line'], 60.5)).toEqual(two)
    expect(readAt(['line'], 70)).toEqual({ ...two, time: 60 * minute })
    // The value of a bar is that of its end
    expect(readAt(['bar'], 10)).toEqual({ ...two, time: 60 * minute })
    expect(readAt(['line', 'bar'], 50)).toEqual({ ...two, time: 60 * minute })
    // One time would not be that of both values
    expect(readAt(['line', 'bar'], 70)).toEqual({
      state: 'value',
      text: '2.0 / 3.0',
      fullText: '2 / 3',
    })
    expect(readAt(['ensemble'], 70)).toEqual(two)
  })

  it('has the lowest and highest value of an area and an ensemble', () => {
    expect(read(['spread'], 20)).toEqual({
      state: 'value',
      text: '2.0 – 7.0',
      fullText: '2 – 7',
    })
    expect(read(['spread'], 40)).toEqual({
      state: 'value',
      text: '4.0',
      fullText: '4',
    })
    // One side of the area has no value
    expect(read(['openArea'], 20)).toEqual({
      state: 'value',
      text: '-10.5 – 2.0',
      fullText: '-10.5 – 2',
    })
    expect(read(['openArea'], 30)).toEqual({ state: 'missing' })
    expect(read(['openArea'], 41)).toEqual({ state: 'ended', time: 40 })
    expect(read(['ensemble'], 30)).toEqual({ state: 'missing' })
  })
})

describe('getValueRoom', () => {
  const room = (ids: string[]) =>
    getValueRoom(ids, { getSource, getDigits, formatNumber })

  it('has room for the lowest and highest value, or for the dash', () => {
    expect(room(['level'])).toEqual([['–', '-00.0', '0.0']])
    expect(room(['empty'])).toEqual([['–']])
    expect(room(['unknown'])).toEqual([])
    expect(room(['ensemble'])).toEqual([['–']])
  })

  it('has room for a range, only when it can be read', () => {
    const digits = { getSource, getDigits, formatNumber }
    expect(getValueRoom(['spread'], digits)).toEqual([['–']])
    expect(getValueRoom(['spread'], digits, true)).toEqual([['–', '0.0 – 0.0']])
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
