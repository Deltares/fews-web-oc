import type { TimeSeriesDisplaySubplotItem } from '@deltares/fews-pi-requests'
import { describe, expect, it } from 'vite-plus/test'
import { timeSeriesDisplayToChartConfig } from '@/lib/charts/timeSeriesDisplayToChartConfig'
import type { DisplayRun } from '@/lib/runs/displayRuns'
import type { Series } from '@/lib/timeseries/timeSeries'
import { getHighestAhead } from './highestAhead'
import type { LegendItem } from './legend'
import type { LoadState } from './levelReport'
import { getThresholdLevels } from './thresholds'

const HOUR = 3_600_000
const NOW = Date.UTC(2026, 11, 31, 12)
const at = (hour: number) => new Date(NOW + hour * HOUR)

type Values = (hour: number) => number | null

interface TestSeries {
  values?: Values
  from?: number
  to?: number
  step?: number
  /** The time step in the header, in hours; false without a fixed one */
  headerStep?: number | false
  unit?: string
  parameter?: string
  valueType?: string
  type?: string
  hidden?: boolean
  state?: LoadState
  members?: number
  axis?: 'left' | 'right'
  run?: number
  levels?: { value: number; label: string }[]
  /** The name of the group of its levels */
  group?: string
}

/** The highest value is at hour 20 */
const peak =
  (top: number, low = 1): Values =>
  (hour) =>
    top - ((top - low) * Math.min(Math.abs(hour - 20), 40)) / 40

interface TestChart {
  view?: [number, number]
  now?: number
  digits?: number
}

function find(items: TestSeries[], chart: TestChart = {}) {
  const config = timeSeriesDisplayToChartConfig({
    items: items.map((item, index) => ({
      request: `s${index}`,
      legend: `Q${item.run ? ` [${item.run}]` : ''} ${index}`,
      type: 'line',
      lineStyle: item.type ?? 'solid',
      yAxis: { axisPosition: item.axis ?? 'left' },
      thresholds: item.levels,
      ...(item.run ? { taskRunId: `run-${item.run}` } : {}),
    })) as TimeSeriesDisplaySubplotItem[],
  })
  const resources: Record<string, Series> = {}
  for (const [index, item] of items.entries()) {
    const { from = -24, to = 48, step = 1, values = peak(5) } = item
    const { headerStep = step } = item
    const series = {
      header: {
        unit: item.unit ?? 'm3/s',
        parameter: item.parameter,
        valueType: item.valueType ?? 'instantaneous',
        timeStep: headerStep
          ? { unit: 'second', multiplier: `${3600 * headerStep}` }
          : undefined,
        thresholds: item.levels?.map(({ value, label }) => ({
          name: label,
          value: `${value}`,
          groupId: item.group,
          groupName: item.group,
        })),
      },
      data: Array.from({ length: (to - from) / step + 1 }, (_, place) => ({
        x: at(from + place * step),
        y: values(from + place * step),
        flag: '0',
      })),
      clone() {
        return { ...this }
      },
    } as unknown as Series
    if (!item.members) resources[`s${index}`] = series
    for (let member = 0; member < (item.members ?? 0); member++)
      resources[`s${index}[${member}]`] = {
        ...series,
        ensemble: { requestKey: `s${index}`, memberId: `${member}` },
      } as Series
  }
  const runs = [1, 2, 3].map((index): DisplayRun => ({
    key: `run-${index}`,
    taskRunId: `run-${index}`,
    index,
    name: 'Example model',
    t0: at(-12 * index),
    isCurrent: index === 2,
  }))
  const [start, end] = chart.view ?? [-24, 48]
  return getHighestAhead({
    config,
    resources,
    levels: getThresholdLevels(config, resources),
    legendItems: config.series.map((series, index) => ({
      id: `item-${index}`,
      markIds: [`${index}:${series.id}:0`],
      hidden: !!items[index].hidden,
    })) as LegendItem[],
    getLoadState: (key) => items[Number(key.slice(1))].state ?? 'loaded',
    view: [at(start), at(end)],
    now: NOW + (chart.now ?? 0) * HOUR,
    runs: items.some(({ run }) => run) ? runs : [],
    getDigits: () => chart.digits ?? 1,
  }).map(({ id, value, time, digits, kind }) => ({
    series: Number.parseInt(id, 10),
    value: value.toFixed(digits),
    hour: (time - NOW) / HOUR,
    kind,
  }))
}

const HIGHEST = { series: 0, value: '5.0', hour: 20, kind: 'highest' }

describe('getHighestAhead', () => {
  it('has the highest value and its time', () => {
    expect(find([{}])).toEqual([HIGHEST])
  })

  it('only counts from now on', () => {
    const falling: Values = (hour) => Math.abs(hour - 20)
    // Higher before now, and from now on it does not get as high again
    expect(find([{ values: falling, from: -24, to: 30 }])).toEqual([])
    expect(find([{ to: -1 }])).toEqual([])
    expect(find([{}], { now: 30 })).toEqual([])
  })

  it('only counts what is in view', () => {
    expect(find([{}], { view: [-24, 10] })).toEqual([
      expect.objectContaining({ hour: 10, kind: 'rising' }),
    ])
    expect(find([{}], { view: [15, 48] })).toEqual([HIGHEST])
    expect(find([{}], { view: [21, 48] })).toEqual([])
  })

  it('says when it still rises at the end', () => {
    expect(find([{ to: 18 }])).toEqual([
      { series: 0, value: '4.8', hour: 18, kind: 'rising' },
    ])
  })

  it('has nothing for a last value that is as high as one before', () => {
    const level: Values = (hour) => (hour < 10 ? hour / 10 : 1)
    expect(find([{ values: level, to: 12 }])).toEqual([])
  })

  it('has nothing for a line that stays the same as it is shown', () => {
    const almost: Values = (hour) => 2 + (peak(0.04, 0)(hour) ?? 0)
    expect(find([{ values: () => 2 }])).toEqual([])
    expect(find([{ values: almost }])).toEqual([])
    expect(find([{ values: almost }], { digits: 3 })).toHaveLength(1)
  })

  it('says "about" when there are fewer values than time steps', () => {
    const thinned = { step: 4, headerStep: 1 }
    expect(find([thinned])).toEqual([{ ...HIGHEST, kind: 'about' }])
    expect(find([{ ...thinned, to: 16 }])).toEqual([])
  })

  it('has nothing when a value is missing', () => {
    const gap: Values = (hour) => (hour === 25 ? null : peak(5)(hour))
    expect(find([{ values: gap }])).toEqual([])
    expect(find([{ values: gap }], { view: [-24, 24] })).toEqual([HIGHEST])
  })

  it.each<[string, TestSeries]>([
    ['bars', { type: 'bar' }],
    ['an ensemble', { members: 3 }],
    ['sums', { valueType: 'accumulative', unit: 'mm' }],
    ['directions', { unit: 'deg', parameter: 'Wind.dir' }],
    ['a hidden series', { hidden: true }],
    ['a series that loads', { state: 'loading' }],
  ])('has nothing for %s', (_name, series) => {
    expect(find([series])).toEqual([])
  })

  it('has a value for a rate that is an amount of its time step', () => {
    expect(find([{ valueType: 'accumulative' }])).toEqual([HIGHEST])
  })

  it('does not round a value to a level that it does not reach', () => {
    const levels = [{ value: 5, label: 'Alarm' }]
    expect(find([{ values: peak(4.98), levels }])).toEqual([
      { ...HIGHEST, value: '4.98' },
    ])
  })

  it.each<[string, number[], string[], string | undefined, number]>([
    ['names for low water', [2, 3], ['Low', 'Very low'], undefined, 0],
    ['Dutch names', [2, 3], ['Laagwater', 'Zeer lage afvoer'], undefined, 0],
    ['a group for low water', [2, 3], ['A', 'B'], 'Drought', 0],
    ['levels that it stays above', [0.2, 0.5], ['A', 'B'], undefined, 0],
    ['levels for high water, also below', [0.2], ['High water'], undefined, 1],
    ['low and high water', [0.2, 6], ['Low', 'High'], undefined, 1],
    ['levels without such names', [2, 6], ['A', 'B'], undefined, 1],
    ['a word that has "low" in it', [4], ['Overflow'], undefined, 1],
  ])('with %s', (_name, values, names, group, count) => {
    const levels = values.map((value, index) => ({
      value,
      label: names[index],
    }))
    expect(find([{ levels, group }])).toHaveLength(count)
  })

  it('has two at most: the highest ones', () => {
    const tops = [3, 6, 4].map((top) => ({ values: peak(top) }))
    expect(find(tops).map(({ series }) => series)).toEqual([1, 2])
  })

  it('has the highest one of each axis', () => {
    const items: TestSeries[] = [
      { values: peak(60) },
      { values: peak(50) },
      { values: peak(3), axis: 'right', unit: 'm' },
    ]
    expect(find(items).map(({ series }) => series)).toEqual([0, 2])
  })

  it('has the current run first', () => {
    const items = [
      { values: peak(6), run: 1 },
      { values: peak(4), run: 2 },
      { values: peak(5), run: 3 },
    ]
    expect(find(items).map(({ series }) => series)).toEqual([1, 0])
  })
})
