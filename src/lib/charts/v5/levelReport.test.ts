import type { TimeSeriesDisplaySubplotItem } from '@deltares/fews-pi-requests'
import { describe, expect, it } from 'vite-plus/test'
import { timeSeriesDisplayToChartConfig } from '@/lib/charts/timeSeriesDisplayToChartConfig'
import type { Series } from '@/lib/timeseries/timeSeries'
import type { LegendItem } from './legend'
import { getLevelReport, getLongestStep, type LoadState } from './levelReport'
import { getThresholdLevels } from './thresholds'

const HOUR = 3_600_000
const levels = [
  { value: 5, label: 'Low', color: '#00ff00' },
  { value: 8, label: 'High', color: '#ff0000' },
]

interface Options {
  values?: (number | null)[]
  /** The hour of the first value */
  from?: number
  /** The time step of the header in hours, false without a fixed one */
  timeStep?: number | false
  /** Hours between the values */
  step?: number
  thresholds?: typeof levels
  members?: number
  hidden?: boolean
  state?: LoadState
  noResource?: boolean
}

function report(items: Options[], period: [number, number] | undefined) {
  const config = timeSeriesDisplayToChartConfig({
    items: items.map(({ thresholds = levels }, index) => ({
      request: `s${index}`,
      legend: `Series ${index}`,
      type: 'line',
      lineStyle: 'solid',
      yAxis: { axisPosition: 'left' },
      thresholds,
    })) as TimeSeriesDisplaySubplotItem[],
  })
  const resources: Record<string, Series> = {}
  items.forEach(({ values = [], from = 0, step = 1, ...item }, index) => {
    if (item.noResource) return
    const series = {
      header: {
        timeStep:
          item.timeStep === false
            ? { times: '00:00' }
            : { unit: 'second', multiplier: `${3600 * (item.timeStep ?? 1)}` },
      },
      data: values.map((y, position) => ({
        x: new Date((from + position * step) * HOUR),
        y,
        flag: '0',
      })),
    } as unknown as Series
    if (!item.members) {
      resources[`s${index}`] = series
      return
    }
    for (let member = 0; member < item.members; member++) {
      resources[`s${index}[${member}]`] = {
        ...series,
        ensemble: { requestKey: `s${index}` },
      } as Series
    }
  })
  const chartLevels = getThresholdLevels(config, resources)
  const legendItems = [
    ...items.map(({ hidden = false }, index) => ({
      id: `${index}`,
      name: `Series ${index}`,
      shortName: `[${index + 1}]`,
      hidden,
      markIds: [`${index}:${config.series[index].id}:0`],
    })),
    {
      id: 'thresholds',
      name: 'Thresholds',
      markIds: [],
      hidden: false,
      levels: chartLevels.map(({ id, name, value }) => ({
        id,
        name,
        value: `${value}`,
        lineIds: [id],
        hidden: false,
      })),
    },
  ] as unknown as LegendItem[]
  return getLevelReport({
    config,
    resources,
    levels: chartLevels,
    legendItems,
    getLoadState: (key) => items[Number(key.slice(1))].state ?? 'loaded',
    period: period?.map((hour) => new Date(hour * HOUR)) as
      | [Date, Date]
      | undefined,
  })
}

const findLevel = ({ passages }: ReturnType<typeof report>, wanted: string) =>
  passages.find(({ levels }) => levels.some(({ value }) => value === wanted))!

const lowest = (items: Options[], period?: [number, number]) => {
  return findLevel(report(items, period), '5')
}

describe('getLevelReport', () => {
  it('names the series above, the first one first, and counts those below', () => {
    const result = report(
      [
        { values: [1, 2, 6, 9] },
        { values: [1, 6, 1, 1] },
        { values: [1, 1, 1, 1] },
      ],
      [0, 3],
    )
    const low = findLevel(result, '5')
    expect(low.above.map(({ name }) => name)).toEqual(['[2]', '[1]'])
    expect(low.above[1]).toMatchObject({
      start: 2 * HOUR,
      max: 9,
      isFromPeriodStart: false,
      isUntilPeriodEnd: true,
    })
    expect(low).toMatchObject({ below: 1, notAbove: 0, leftOut: {} })
    const high = findLevel(result, '8')
    expect(high.above).toHaveLength(1)
    expect(high.below).toBe(2)
  })

  it('has a series that starts above since the period only when it does', () => {
    expect(lowest([{ values: [6, 7] }], [0, 1]).above[0]).toMatchObject({
      isFromPeriodStart: true,
      isUntilPeriodEnd: true,
    })
    // A forecast in a longer period
    expect(
      lowest([{ values: [6, 7], from: 10 }], [0, 48]).above[0],
    ).toMatchObject({
      startsAbove: true,
      isFromPeriodStart: false,
      isUntilPeriodEnd: false,
    })
    // Without a period nothing is known about its start
    expect(lowest([{ values: [6, 7] }]).above[0]).toMatchObject({
      isFromPeriodStart: false,
      isUntilPeriodEnd: false,
    })
  })

  it.each<[string, Options]>([
    ['loading', { values: [1, 1], state: 'loading' }],
    ['failed', { values: [1, 1], state: 'failed' }],
    ['noValues', { values: [] }],
    ['noValues', { values: [null, null] }],
    ['noValues', { noResource: true }],
    ['hidden', { values: [1, 1], hidden: true }],
    ['ensemble', { values: [1, 1], members: 3 }],
    ['otherLevels', { values: [1, 1], thresholds: [levels[1]] }],
  ])('never says below of a series that is %s', (reason, options) => {
    const level = lowest([{ values: [1, 1] }, options], [0, 1])
    expect(level).toMatchObject({
      above: [],
      below: 1,
      notAbove: 0,
      leftOut: { [reason]: 1 },
    })
  })

  it('never says above of the earlier values while a period loads', () => {
    expect(
      lowest([{ values: [9, 9], state: 'loading' }], [0, 9]),
    ).toMatchObject({ above: [], below: 0, leftOut: { loading: 1 } })
  })

  it('keeps a value equal to the level and missing values apart', () => {
    expect(
      lowest([{ values: [1, 5, 1] }, { values: [1, null, 1] }], [0, 2]),
    ).toMatchObject({ below: 1, notAbove: 1, hasGaps: true })
  })

  it('says below only as far as the values of a series go', () => {
    const missing = (count: number) => new Array<null>(count).fill(null)
    // A last value that is almost the level, and nothing after it
    const row = lowest(
      [
        { values: [1, 2, 3, 4, 4.9, ...missing(236)] },
        { values: [1, 2, 3, 4, 4] },
        { values: [...missing(200), ...new Array<number>(41).fill(1)] },
        { values: [1, 5], from: 10 },
        { values: new Array<number>(241).fill(1) },
      ],
      [0, 240],
    )
    expect(row).toMatchObject({ above: [], below: 1, notAbove: 0 })
    expect(row.partly).toEqual([
      { names: ['[1]', '[2]'], isBelow: true, hasGaps: false, until: 4 * HOUR },
      { names: ['[3]'], isBelow: true, hasGaps: false, from: 200 * HOUR },
      {
        names: ['[4]'],
        isBelow: false,
        hasGaps: false,
        from: 10 * HOUR,
        until: 11 * HOUR,
      },
    ])
  })

  it('names series that end at the same time together', () => {
    expect(
      lowest([{ values: [1, 1] }, { values: [2, 2] }], [0, 9]).partly,
    ).toMatchObject([{ names: ['[1]', '[2]'], until: HOUR }])
  })

  it('takes a value within a time step from the period as its edge', () => {
    expect(lowest([{ values: [1, 1], from: 0.5 }], [0, 2])).toMatchObject({
      below: 1,
      partly: [],
    })
    // Nothing is known without a fixed time step
    expect(
      lowest([{ values: [1, 1], from: 0.5, timeStep: false }], [0, 2]),
    ).toMatchObject({ below: 0, partly: [{ names: ['[1]'] }] })
  })

  it('does not take the distance of the first values as the time step', () => {
    const missing = new Array<null>(99).fill(null)
    const late = lowest(
      [{ values: [6, ...missing, ...new Array<number>(21).fill(6)] }],
      [0, 220],
    )
    expect(late.above[0]).toMatchObject({
      isFromPeriodStart: true,
      isUntilPeriodEnd: false,
      last: 120 * HOUR,
    })
    const daily = lowest([{ values: [6, 6], from: 48, step: 48 }], [0, 140])
    expect(daily.above[0]).toMatchObject({
      isFromPeriodStart: false,
      isUntilPeriodEnd: false,
    })
  })

  it('has the start of the last time above when a series ends above', () => {
    expect(
      lowest([{ values: [1, 6, 1, 1, 7, 8] }], [0, 5]).above[0],
    ).toMatchObject({
      passages: 2,
      end: HOUR,
      lastStart: 4 * HOUR,
      endsAbove: true,
      isUntilPeriodEnd: true,
    })
  })

  it('says until when a series that is no longer above has values', () => {
    const [above] = lowest([{ values: [1, 6, 1, 1], from: 3 }], [0, 240]).above
    expect(above).toMatchObject({ valuesFrom: 3 * HOUR, valuesUntil: 6 * HOUR })
    const [whole] = lowest([{ values: [1, 6, 1, 1] }], [0, 3]).above
    expect(whole.valuesFrom).toBeUndefined()
    expect(whole.valuesUntil).toBeUndefined()
  })

  it('names a series without any level once, not for each level', () => {
    const result = report(
      [{ values: [1, 1] }, { values: [9, 9], thresholds: [] }],
      [0, 1],
    )
    expect(result.withoutLevels).toEqual(['[2]'])
    expect(result.passages.map(({ leftOut }) => leftOut)).toEqual([{}])
  })

  it('has one entry for levels with the same result, in their order', () => {
    const names = (items: Options[]) =>
      report(items, [0, 1]).passages.map((passage) =>
        passage.levels.map(({ name }) => name),
      )
    const [first, second] = names([{ values: [1, 6] }]).flat()
    expect(names([{ values: [1, 6] }])).toEqual([[first], [second]])
    expect(names([{ values: [1, 2] }])).toEqual([[first, second]])
  })

  it('keeps levels of other series apart, also with equal counts', () => {
    const [low, high] = levels
    const { passages } = report(
      [
        { values: [1, 1], thresholds: [low] },
        { values: [1, 1], thresholds: [high] },
      ],
      [0, 1],
    )
    expect(passages).toHaveLength(2)
  })

  it('has no levels without thresholds', () => {
    expect(report([{ values: [1], thresholds: [] }], [0, 1]).passages).toEqual(
      [],
    )
  })

  it('says how much earlier a start can be with fewer values than there are', () => {
    expect(report([{ values: [1, 6] }], [0, 1]).imprecision).toBeUndefined()
    expect(report([{ values: [1, 6], step: 12 }], [0, 12]).imprecision).toBe(
      11 * HOUR,
    )
    // Also when nothing is above, as a short peak can be left out
    expect(report([{ values: [1, 1], step: 12 }], [0, 12]).imprecision).toBe(
      11 * HOUR,
    )
    // A day has 25 hours when the clock goes back, but a time step of an hour
    expect(getLongestStep(24 * HOUR)).toBe(25 * HOUR)
    expect(getLongestStep(HOUR)).toBe(HOUR)
  })
})
