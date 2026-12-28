import { bisectLeft } from 'd3'
import { isReliableData } from '@/lib/charts/dataFromResources'
import type { ChartConfig } from '@/lib/charts/types/ChartConfig'
import type { ChartSeries } from '@/lib/charts/types/ChartSeries'
import { getRunKeys } from '@/lib/runs/displayRuns'
import type { Series } from '@/lib/timeseries/timeSeries'
import type { SeriesData } from '@/lib/timeseries/types/SeriesData'
import { getYScaleId, getYScales, type YScale } from './yScales'

/**
 * The bars of a series, in order of time. A bar is drawn from `start` to `x`,
 * and has NaN as `y` when nothing is drawn there.
 */
export interface BarRows {
  x: number[]
  start: number[]
  y: number[]
}

/** The value by time, NaN for a missing or unreliable one */
export function getValuesByTime(data: SeriesData[]): Map<number, number> {
  const values = new Map<number, number>()
  for (const event of data) {
    if (event.x === null) continue
    const time = event.x instanceof Date ? event.x.getTime() : event.x
    if (!Number.isFinite(time)) continue
    values.set(
      time,
      event.y === null || !Number.isFinite(event.y) || !isReliableData(event)
        ? Number.NaN
        : event.y,
    )
  }
  return values
}

/** FEWS bars represent the interval ending at the sample timestamp */
const getStarts = (x: number[]) => x.map((time, index) => x[index - 1] ?? time)

export function getBarRows(
  item: ChartSeries,
  resources: Record<string, Series>,
): BarRows | undefined {
  const data = resources[item.dataResources[0]]?.data
  if (!data) return undefined
  const values = getValuesByTime(data)
  const x = [...values.keys()]
  return { x, start: getStarts(x), y: [...values.values()] }
}

/** The bars of several series on the times of all of them: `y0`, `y1`, … */
export function getStackedBarRows(
  items: ChartSeries[],
  resources: Record<string, Series>,
): Record<string, number[]> {
  const values = items.map((item) =>
    getValuesByTime(resources[item.dataResources[0]].data ?? []),
  )
  const x = [...new Set(values.flatMap((byTime) => [...byTime.keys()]))].sort(
    (a, b) => a - b,
  )
  const rows: Record<string, number[]> = { x, start: getStarts(x) }
  for (const [index, byTime] of values.entries()) {
    rows[`y${index}`] = x.map((time) => byTime.get(time) ?? Number.NaN)
  }
  return rows
}

/** The bar series on one axis */
export function getBarSeries(
  chartSeries: ChartSeries[],
  yScale: string,
  yScales: YScale[],
  resources: Record<string, Series>,
): ChartSeries[] {
  return chartSeries.filter(
    (candidate) =>
      candidate.type === 'bar' &&
      candidate.visibleInPlot !== false &&
      getYScaleId(candidate, yScales) === yScale &&
      resources[candidate.dataResources[0]]?.data !== undefined,
  )
}

/**
 * The bar series of one axis in groups that are each stacked from zero: the sum
 * of two forecasts for the same time has no meaning. The first group is filled,
 * the others are outlines over it.
 *
 * With one run there is one group. With more, those without a run, e.g.
 * measurements, are the first one: under one of the runs they would make that
 * one look higher than the others.
 */
export function getBarGroups(
  barSeries: ChartSeries[],
  forecastLegend?: string,
): ChartSeries[][] {
  const keys = getRunKeys(barSeries, forecastLegend)
  const runs = new Set(keys.filter((key) => key !== undefined))
  const groups =
    runs.size > 1
      ? [undefined, ...runs].map((run) =>
          barSeries.filter((_, index) => keys[index] === run),
        )
      : [barSeries]
  return groups.filter((group) => group.length > 0)
}

/** The bars that are drawn for each bar series, stacked or not */
export function getDrawnBars(
  config: ChartConfig,
  resources: Record<string, Series>,
  forecastLegend?: string,
): Map<ChartSeries, BarRows> {
  const drawn = new Map<ChartSeries, BarRows>()
  const yScales = getYScales(config.yAxis)
  for (const { id: yScale } of yScales) {
    const groups = getBarGroups(
      getBarSeries(config.series, yScale, yScales, resources),
      forecastLegend,
    )
    for (const stack of groups) {
      addDrawnBars(drawn, stack, resources)
    }
  }
  return drawn
}

function addDrawnBars(
  drawn: Map<ChartSeries, BarRows>,
  stack: ChartSeries[],
  resources: Record<string, Series>,
) {
  if (stack.length === 1) {
    const rows = getBarRows(stack[0], resources)
    if (rows) drawn.set(stack[0], rows)
  } else if (stack.length > 1) {
    // Once for all of them, as it goes through the values of each
    const { x, start, ...values } = getStackedBarRows(stack, resources)
    for (const [index, item] of stack.entries()) {
      drawn.set(item, { x, start, y: values[`y${index}`] })
    }
  }
}

/**
 * The row of the bar at a time: after its start, up to and including its end.
 * The first one has no width, and only counts at its own time.
 */
export function findBarRow({ x, start }: BarRows, time: number) {
  const row = bisectLeft(x, time)
  return x[row] === time || start[row] < time ? row : undefined
}
