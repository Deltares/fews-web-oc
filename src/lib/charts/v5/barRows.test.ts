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

  it('has the times of all series for stacked bars', () => {
    const config = getConfig('slow', 'fast')
    const x = [0, 10, 20, 30, 40]
    const start = [0, 0, 10, 20, 30]
    const none = Number.NaN
    expect(getDrawnBars(config, series).get(config.series[0])).toEqual({
      x,
      start,
      y: [1, none, none, none, 2],
    })
    expect(getDrawnBars(config, series).get(config.series[1])).toEqual({
      x,
      start,
      y: [none, 3, none, 5, 6],
    })
  })

  it('goes through the values once for a stack', () => {
    const config = getConfig('slow', 'fast')
    let reads = 0
    const counted = Object.fromEntries(
      Object.entries(series).map(([key, value]) => [
        key,
        {
          get data() {
            reads++
            return value.data
          },
        } as Series,
      ]),
    )
    const bars = [...getDrawnBars(config, counted).values()]
    expect(bars).toHaveLength(2)
    expect(bars[0].x).toBe(bars[1].x)
    // To see which have data, and then their values
    expect(reads).toBe(4)
  })

  it('does not stack with a series without data', () => {
    const config = getConfig('slow', 'unknown')
    expect(getDrawnBars(config, series).get(config.series[0])?.x).toEqual([
      0, 40,
    ])
    expect(getDrawnBars(config, series).get(config.series[1])).toBeUndefined()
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
