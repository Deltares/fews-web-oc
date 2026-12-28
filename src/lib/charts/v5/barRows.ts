import { bisectLeft, bisectRight, median } from 'd3'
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

/**
 * The usual width of a bar, or else of the intervals without a value; undefined
 * when none of them has a width
 */
export function getStep({ x, start, y }: BarRows): number | undefined {
  const getWidths = (rows: number[]) =>
    rows.map((row) => x[row] - start[row]).filter((width) => width > 0)
  const rows = [...x.keys()]
  return (
    median(getWidths(rows.filter((row) => Number.isFinite(y[row])))) ??
    median(getWidths(rows))
  )
}

/** Steps that differ less are the same, e.g. of months */
const MAX_STEP_RATIO = 1.5

export const isSameStep = (a: number, b: number) =>
  a <= b * MAX_STEP_RATIO && b <= a * MAX_STEP_RATIO

/**
 * The bars of the series of one axis, each with its own intervals. Where a bar
 * starts is not known from its own series when that has no time before it: it is
 * the first one, or it comes after a gap. It is then from a series with the same
 * step, as of measurements that end where a forecast starts. Else one bar over
 * the whole gap would hide those of the others.
 */
export function getAxisBarRows(
  series: ChartSeries[],
  resources: Record<string, Series>,
): Map<ChartSeries, BarRows> {
  const all = series.flatMap((item) => {
    const rows = getBarRows(item, resources)
    return rows ? [{ item, rows, step: getStep(rows) }] : []
  })
  return new Map(
    all.map(({ item, rows, step }) => {
      const others = all.flatMap((other) => {
        const otherStep = step ?? other.step
        return other.item !== item &&
          otherStep &&
          isSameStep(otherStep, other.step ?? otherStep)
          ? [{ x: other.rows.x, step: otherStep }]
          : []
      })
      return [item, others.length > 0 ? closeGaps(rows, others) : rows]
    }),
  )
}

/** With an empty row for the part of a gap before the start of a bar */
function closeGaps(
  { x, start, y }: BarRows,
  others: { x: number[]; step: number }[],
): BarRows {
  const rows: BarRows = { x: [], start: [], y: [] }
  const add = (from: number, to: number, value: number) => {
    rows.start.push(from)
    rows.x.push(to)
    rows.y.push(value)
  }
  for (const [row, end] of x.entries()) {
    const ownStart = start[row]
    const isFirst = row === 0
    const starts = others.flatMap(({ x: times, step }) => {
      if (!isFirst && end - ownStart <= step * MAX_STEP_RATIO) return []
      // Not just before the end, as of a series that has other times
      const previous =
        times[bisectRight(times, end - step / MAX_STEP_RATIO) - 1]
      const isNear = !isFirst || end - previous <= step * MAX_STEP_RATIO
      return previous !== undefined && isNear ? [previous] : []
    })
    const last = starts.length > 0 ? Math.max(...starts) : ownStart
    if (isFirst) {
      add(last, end, y[row])
    } else if (last > ownStart) {
      add(ownStart, last, Number.NaN)
      add(last, end, y[row])
    } else {
      add(ownStart, end, y[row])
    }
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
 * The bar series of one axis in a group for each run. The first group is filled,
 * the others are outlines over it.
 *
 * With one run there is one group. With more, those without a run, e.g.
 * measurements, are the first one, as they are not of one of the runs.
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

/** The bars that are drawn for each bar series */
export function getDrawnBars(
  config: ChartConfig,
  resources: Record<string, Series>,
): Map<ChartSeries, BarRows> {
  const yScales = getYScales(config.yAxis)
  return new Map(
    yScales
      .map(({ id }) => getBarSeries(config.series, id, yScales, resources))
      .flatMap((series) => [...getAxisBarRows(series, resources)]),
  )
}

/**
 * The row of the bar at a time: after its start, up to and including its end.
 * The first one has no width, and only counts at its own time.
 */
export function findBarRow({ x, start }: BarRows, time: number) {
  const row = bisectLeft(x, time)
  return x[row] === time || start[row] < time ? row : undefined
}
