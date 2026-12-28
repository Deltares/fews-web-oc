import { bisectLeft } from 'd3'
import { isReliableData } from '@/lib/charts/dataFromResources'
import type { ChartConfig } from '@/lib/charts/types/ChartConfig'
import type { ChartSeries } from '@/lib/charts/types/ChartSeries'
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

export interface BarRuns {
  /** Of the first run, and those without a run, e.g. measurements */
  filled: ChartSeries[]
  /** Of each other run, which are drawn as outlines over the filled ones */
  outlined: ChartSeries[][]
}

/**
 * The bar series of one axis by task run. Only the bars of one run are stacked:
 * the sum of two forecasts for the same time has no meaning.
 */
export function getBarRuns(barSeries: ChartSeries[]): BarRuns {
  const [first, ...others] = new Set(
    barSeries.flatMap(({ taskRunId }) => taskRunId || []),
  )
  return {
    filled: barSeries.filter(
      ({ taskRunId }) => !taskRunId || taskRunId === first,
    ),
    outlined: others.map((run) =>
      barSeries.filter(({ taskRunId }) => taskRunId === run),
    ),
  }
}

/** The bars that are drawn for each bar series, stacked or not */
export function getDrawnBars(
  config: ChartConfig,
  resources: Record<string, Series>,
): Map<ChartSeries, BarRows> {
  const drawn = new Map<ChartSeries, BarRows>()
  const yScales = getYScales(config.yAxis)
  for (const { id: yScale } of yScales) {
    const { filled, outlined } = getBarRuns(
      getBarSeries(config.series, yScale, yScales, resources),
    )
    for (const stack of [filled, ...outlined]) {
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
