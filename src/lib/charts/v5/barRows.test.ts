import type { TimeSeriesDisplaySubplot } from '@deltares/fews-pi-requests'
import { describe, expect, it } from 'vite-plus/test'
import { timeSeriesDisplayToChartConfig } from '@/lib/charts/timeSeriesDisplayToChartConfig'
import type { Series } from '@/lib/timeseries/timeSeries'
import { findBarRow, getDrawnBars } from './barRows'

const getConfig = (...requests: string[]) =>
  timeSeriesDisplayToChartConfig({
    items: requests.map((request) => ({
      request,
      legend: request,
      type: 'line',
      lineStyle: 'bar',
      yAxis: { axisPosition: 'left' },
    })),
  } as TimeSeriesDisplaySubplot)

const resource = (values: [time: number, value: number | null][]) =>
  ({
    data: values.map(([x, y]) => ({ x: new Date(x), y, flag: '0' })),
  }) as Series

const series = {
  slow: resource([
    [0, 1],
    [40, 2],
  ]),
  fast: resource([
    [10, 3],
    [20, null],
    [30, 5],
    [40, 6],
  ]),
}

describe('getDrawnBars', () => {
  it('keeps the interval of a missing value, without a bar', () => {
    const config = getConfig('fast')
    expect(getDrawnBars(config, series).get(config.series[0])).toEqual({
      x: [10, 20, 30, 40],
      start: [10, 10, 20, 30],
      y: [3, Number.NaN, 5, 6],
    })
  })

  it('has the own intervals of each series', () => {
    const config = getConfig('slow', 'fast')
    expect(getDrawnBars(config, series).get(config.series[0])).toEqual({
      x: [0, 40],
      start: [0, 0],
      y: [1, 2],
    })
    expect(getDrawnBars(config, series).get(config.series[1])).toEqual({
      x: [10, 20, 30, 40],
      // The other one has another step, so it does not say where this starts
      start: [10, 10, 20, 30],
      y: [3, Number.NaN, 5, 6],
    })
  })

  it('starts the first bar at the end of another one, when that is near', () => {
    const config = getConfig('measured', 'forecast')
    const getStart = (first: number) =>
      getDrawnBars(config, {
        measured: resource([
          [0, 1],
          [10, 1],
          [20, 1],
        ]),
        forecast: resource([
          [first, 2],
          [first + 10, 2],
        ]),
      }).get(config.series[1])?.start[0]
    expect([20, 30, 35, 40].map(getStart)).toEqual([10, 20, 20, 40])
  })

  it('has no bars for a series without data', () => {
    const config = getConfig('slow', 'unknown')
    expect(getDrawnBars(config, series).get(config.series[0])?.x).toEqual([
      0, 40,
    ])
    expect(getDrawnBars(config, series).get(config.series[1])).toBeUndefined()
  })
})

describe('getDrawnBars of a series with a gap', () => {
  const gappy = resource([
    [0, 1],
    [10, 1],
    [20, 1],
    [60, 1],
    [70, 1],
  ])
  const full = resource(
    [0, 10, 20, 30, 40, 50, 60, 70].map((time) => [time, 2]),
  )

  it('has no bar in the gap, when another one says where it starts', () => {
    const config = getConfig('gappy', 'full')
    const bars = getDrawnBars(config, { gappy, full })
    expect(bars.get(config.series[0])).toEqual({
      x: [0, 10, 20, 50, 60, 70],
      start: [0, 0, 10, 20, 50, 60],
      y: [1, 1, 1, Number.NaN, 1, 1],
    })
  })

  it('stays as it is by itself', () => {
    const config = getConfig('gappy')
    const bars = getDrawnBars(config, { gappy })
    expect(bars.get(config.series[0])).toEqual({
      x: [0, 10, 20, 60, 70],
      start: [0, 0, 10, 20, 60],
      y: [1, 1, 1, 1, 1],
    })
  })
})

describe('findBarRow', () => {
  const rows = { x: [10, 20], start: [10, 10], y: [1, 2] }

  it('has the bar after its start, up to and including its end', () => {
    expect([9, 10, 11, 20, 21].map((time) => findBarRow(rows, time))).toEqual([
      undefined,
      0,
      1,
      1,
      undefined,
    ])
  })
})
