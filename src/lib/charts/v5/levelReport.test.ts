import type { TimeSeriesDisplaySubplotItem } from '@deltares/fews-pi-requests'
import { describe, expect, it } from 'vitest'
import { timeSeriesDisplayToChartConfig } from '@/lib/charts/timeSeriesDisplayToChartConfig'
import type { Series } from '@/lib/timeseries/timeSeries'
import type { LegendItem } from './legend'
import { getLevelReport, type LoadState } from './levelReport'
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
      header: { timeStep: { unit: 'hour' } },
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
      [Date, Date] | undefined,
  })
}

const lowest = (items: Options[], period?: [number, number]) => {
  const { levels: rows } = report(items, period)
  return rows.find(({ value }) => value === '5')!
}

describe('getLevelReport', () => {
  it('names the series above, the first one first, and counts those below', () => {
    const { levels: rows } = report(
      [
        { values: [1, 2, 6, 9] },
        { values: [1, 6, 1, 1] },
        { values: [1, 1, 1, 1] },
      ],
      [0, 3],
    )
    const low = rows.find(({ value }) => value === '5')!
    expect(low.above.map(({ name }) => name)).toEqual(['[2]', '[1]'])
    expect(low.above[1]).toMatchObject({
      start: 2 * HOUR,
      max: 9,
      isFromPeriodStart: false,
      isUntilPeriodEnd: true,
    })
    expect(low).toMatchObject({ below: 1, notAbove: 0, leftOut: {} })
    const high = rows.find(({ value }) => value === '8')!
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
    ['otherLevels', { values: [1, 1], thresholds: [] }],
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
      lowest([{ values: [1, 5] }, { values: [1, null, 1] }], [0, 2]),
    ).toMatchObject({ below: 1, notAbove: 1, hasGaps: true })
  })

  it('has no levels without thresholds', () => {
    expect(report([{ values: [1], thresholds: [] }], [0, 1]).levels).toEqual([])
  })

  it('says how much earlier a start can be with fewer values than there are', () => {
    expect(report([{ values: [1, 6] }], [0, 1]).imprecision).toBeUndefined()
    expect(report([{ values: [1, 6], step: 12 }], [0, 12]).imprecision).toBe(
      11 * HOUR,
    )
  })
})
