import { bisectLeft, median } from 'd3'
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

/** The usual width of a bar; undefined without a bar that has a width */
export function getStep({ x, start }: BarRows): number | undefined {
  return median(
    x.map((time, index) => time - start[index]).filter((width) => width > 0),
  )
}

/** More than this many steps before a bar is not the start of it */
const MAX_FIRST_STEPS = 1.5

/**
 * The bars of the series of one group, each with its own intervals. Where the
 * first bar of a series starts is not known from its own times. It is from those
 * of another one that ends there, as measurements do where a forecast starts.
 */
export function getGroupBarRows(
  group: ChartSeries[],
  resources: Record<string, Series>,
): Map<ChartSeries, BarRows> {
  const all = group.flatMap((item) => {
    const rows = getBarRows(item, resources)
    return rows ? [{ item, rows, step: getStep(rows) }] : []
  })
  return new Map(
    all.map(({ item, rows, step }) => {
      const [first] = rows.x
      const starts = all.flatMap(({ rows: { x }, step: otherStep }) => {
        const previous = x[bisectLeft(x, first) - 1]
        const longest = MAX_FIRST_STEPS * (step ?? otherStep ?? 0)
        return first - previous <= longest ? [previous] : []
      })
      return [
        item,
        starts.length > 0
          ? { ...rows, start: [Math.max(...starts), ...rows.start.slice(1)] }
          : rows,
      ]
    }),
  )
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
  forecastLegend?: string,
): Map<ChartSeries, BarRows> {
  const yScales = getYScales(config.yAxis)
  return new Map(
    yScales
      .flatMap(({ id }) =>
        getBarGroups(
          getBarSeries(config.series, id, yScales, resources),
          forecastLegend,
        ),
      )
      .flatMap((group) => [...getGroupBarRows(group, resources)]),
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
