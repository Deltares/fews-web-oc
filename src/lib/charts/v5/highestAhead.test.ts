import type { TimeSeriesDisplaySubplotItem } from '@deltares/fews-pi-requests'
import { describe, expect, it } from 'vite-plus/test'
import { timeSeriesDisplayToChartConfig } from '@/lib/charts/timeSeriesDisplayToChartConfig'
import type { DisplayRun } from '@/lib/runs/displayRuns'
import type { Series } from '@/lib/timeseries/timeSeries'
import { getHighestAhead, type HighestAhead } from './highestAhead'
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
  /** Of a forecast without a run: its T0 in hours */
  forecastDate?: number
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
  now?: number
  digits?: number
  /** Whether run 1, 2 and 3 are current: the second one is */
  current?: (boolean | undefined)[]
  /** After zooming in: only these values are there */
  zoom?: [number, number]
  /** What was found before that */
  known?: HighestAhead[]
}

function findAll(items: TestSeries[], chart: TestChart = {}) {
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
        forecastDate:
          item.forecastDate === undefined ? undefined : at(item.forecastDate),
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
      })).filter(
        ({ x }) =>
          !chart.zoom || (x >= at(chart.zoom[0]) && x <= at(chart.zoom[1])),
      ),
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
  const current = chart.current ?? [false, true, false]
  const runs = [1, 2, 3].map((index): DisplayRun => ({
    key: `run-${index}`,
    taskRunId: `run-${index}`,
    index,
    name: 'Example model',
    t0: at(-12 * index),
    isCurrent: current[index - 1],
  }))
  const options = {
    config,
    resources,
    levels: getThresholdLevels(config, resources),
    legendItems: config.series.map((series, index) => ({
      id: `item-${index}`,
      markIds: [`${index}:${series.id}:0`],
      hidden: !!items[index].hidden,
    })) as LegendItem[],
    getLoadState: (key: string) =>
      items[Number(key.slice(1))].state ?? 'loaded',
    isWhole: !chart.zoom,
    now: NOW + (chart.now ?? 0) * HOUR,
    runs: items.some(({ run }) => run) ? runs : [],
    getDigits: () => chart.digits ?? 1,
  }
  return getHighestAhead(options, chart.known)
}

const find = (items: TestSeries[], chart?: TestChart) =>
  findAll(items, chart).map(({ id, value, time, digits, kind }) => ({
    series: Number.parseInt(id, 10),
    value: value.toFixed(digits),
    hour: (time - NOW) / HOUR,
    kind,
  }))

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

  describe('after zooming in', () => {
    const items = [{}]
    const known = findAll(items)

    it('still has the highest value of the whole period', () => {
      expect(find(items, { zoom: [15, 30], known })).toEqual([HIGHEST])
      // Of the values in view the last one is the highest, and not of all
      expect(find(items, { zoom: [0, 10], known })).toEqual([HIGHEST])
      expect(find(items, { zoom: [-20, -10], known })).toEqual([HIGHEST])
    })

    it('has nothing when that is not known', () => {
      expect(find(items, { zoom: [15, 30] })).toEqual([])
    })

    it('has nothing when there are other values now', () => {
      const other = (values: Values) =>
        find([{ values }], { zoom: [15, 30], known })
      expect(other(peak(6))).toEqual([])
      expect(other(peak(4))).toEqual([])
    })

    it('has nothing when now has passed it', () => {
      expect(find(items, { zoom: [15, 30], known, now: 21 })).toEqual([])
    })
  })

  it('is as before while the same values load again', () => {
    const items: TestSeries[] = [{ state: 'loading' }]
    expect(find(items)).toEqual([])
    expect(find(items, { known: findAll([{}]) })).toEqual([HIGHEST])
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

  it('has nothing when a value is missing in between', () => {
    const gap: Values = (hour) => (hour === 25 ? null : peak(5)(hour))
    expect(find([{ values: gap }])).toEqual([])
  })

  it('says "about" when values are missing after now or at the end', () => {
    const only =
      (from: number, until: number): Values =>
      (hour) =>
        hour >= from && hour <= until ? peak(5)(hour) : null
    const about = [{ ...HIGHEST, kind: 'about' }]
    expect(find([{ values: only(-24, 40) }])).toEqual(about)
    expect(find([{ values: only(4, 48) }])).toEqual(about)
    expect(find([{ from: 4 }])).toEqual(about)
    // Nor is it "still rising" when the rest is missing
    expect(find([{ values: only(-24, 15) }])).toEqual([])
  })

  it('has a peak at the first value after now', () => {
    const daily: TestSeries = {
      from: -44,
      to: 100,
      step: 24,
      // The first one after now is at hour 4
      values: (hour) => (hour === 4 ? 6 : 2 + hour / 100),
    }
    expect(find([daily])).toEqual([
      { series: 0, value: '6.0', hour: 4, kind: 'highest' },
    ])
    const falling: Values = (hour) => 10 - hour / 10
    expect(find([{ ...daily, values: falling }])).toEqual([])
    expect(find([{ values: falling }])).toEqual([])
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
    ['German names', [2], ['Niedrigwasser'], undefined, 0],
    ['a group for low water', [2, 3], ['A', 'B'], 'Drought', 0],
    ['"min" as a word', [2, 3], ['Q min', 'Minimum'], undefined, 0],
    ['levels for high water', [0.2], ['High water'], undefined, 1],
    ['low and high water', [0.2, 6], ['Low', 'High'], undefined, 1],
    ['levels without such names', [2, 6], ['A', 'B'], undefined, 1],
    ['a word that has "low" in it', [4], ['Overflow'], undefined, 1],
    ['a name that starts with it', [0.2], ['Lowestoft'], undefined, 1],
    // In a flood it stays above all of these
    ['alarm levels', [0.2, 0.5], ['Alarm level', 'Warning'], undefined, 1],
    ['German alarm levels', [0.5], ['Alarmstufe 3'], undefined, 1],
    ['colors', [0.5], ['Code red'], undefined, 1],
    ['small floods', [0.2, 0.5], ['Minor', 'Moderate'], undefined, 1],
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

  describe('of several runs', () => {
    const falling: Values = (hour) => 10 - hour / 10
    const getSeries = (items: TestSeries[], chart?: TestChart) =>
      find(items, chart).map(({ series }) => series)
    const older = { values: peak(6), run: 1 }
    const current = { values: peak(4), run: 2 }

    it('only has the current one', () => {
      expect(getSeries([older, current])).toEqual([1])
      expect(
        getSeries([older, current, { ...current, values: peak(5) }]),
      ).toEqual([2, 1])
    })

    it.each<[string, TestSeries]>([
      ['falls', { values: falling }],
      ['misses a value', { values: (hour) => (hour === 9 ? null : 3) }],
      ['is hidden', { hidden: true }],
      ['ended', { to: -2 }],
      ['is of bars', { type: 'bar' }],
      ['loads', { state: 'loading' }],
    ])('has no older one when the current one %s', (_name, more) => {
      expect(getSeries([older, { ...current, ...more }])).toEqual([])
    })

    it('has the first one when it is not known which one is current', () => {
      const unknown = { current: [] }
      expect(getSeries([older, current], unknown)).toEqual([0])
      expect(getSeries([current], unknown)).toEqual([])
      expect(getSeries([older], { current: [false] })).toEqual([])
    })

    it('has those of all models with a current run', () => {
      expect(
        getSeries([older, current], { current: [true, true, false] }),
      ).toEqual([0, 1])
    })

    it('has no line for reference beside a forecast', () => {
      const design = { values: peak(9) }
      expect(getSeries([design, current])).toEqual([1])
      expect(getSeries([design, { ...current, values: falling }])).toEqual([])
      expect(getSeries([design, { forecastDate: -2 }])).toEqual([1])
      expect(getSeries([design])).toEqual([0])
    })

    it('has the newest forecast when there are only forecast dates', () => {
      const forecast = (forecastDate: number, values = peak(5)) => ({
        forecastDate,
        values,
      })
      expect(getSeries([forecast(-14), forecast(-2, peak(4))])).toEqual([1])
      expect(getSeries([forecast(-14), forecast(-2, falling)])).toEqual([])
    })
  })
})
