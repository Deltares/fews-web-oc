import { bisectLeft, bisectRight, max, median, min } from 'd3'
import { isReliableData } from '@/lib/charts/dataFromResources'
import type { ChartConfig } from '@/lib/charts/types/ChartConfig'
import type { ChartSeries } from '@/lib/charts/types/ChartSeries'
import { getStyledRunKeys } from '@/lib/runs/displayRuns'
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

interface SteppedBars {
  item: ChartSeries
  rows: BarRows
  step: number | undefined
}

/**
 * The bars of the series of one axis, each with its own intervals. Where a bar
 * starts is not known from its own series when that has no time before it: it is
 * the first one, or it comes after a gap. The times of the others then say more.
 */
export function getAxisBarRows(
  series: ChartSeries[],
  resources: Record<string, Series>,
): Map<ChartSeries, BarRows> {
  const all: SteppedBars[] = series.flatMap((item) => {
    const rows = getBarRows(item, resources)
    return rows ? [{ item, rows, step: getStep(rows) }] : []
  })
  return new Map(
    all.map((bars) => {
      const others = all.filter((other) => other !== bars)
      return [bars.item, closeGaps(widenFirstBar(bars, others), others)]
    }),
  )
}

/**
 * The first bar is one step wide when another series has a time before it, as
 * measurements have before a forecast. That is the step to its second time when
 * the steps of a forecast grow. One value has the shortest step of the others.
 */
function widenFirstBar(bars: SteppedBars, others: SteppedBars[]): SteppedBars {
  const { rows } = bars
  const step = bars.step ?? min(others, (other) => other.step)
  if (step === undefined || rows.x.length === 0) return bars
  const [first, second = Infinity] = rows.x
  const start = Math.round(first - Math.min(step, second - first))
  return others.some((other) => other.rows.x[0] <= start)
    ? { ...bars, rows: { ...rows, start: [start, ...rows.start.slice(1)] } }
    : bars
}

/**
 * A bar after a gap starts at the last time of another series with the same
 * step, with an empty row for the part before it. Else one bar over the whole
 * gap would hide those of the others.
 */
function closeGaps(
  { rows: { x, start, y }, step }: SteppedBars,
  others: SteppedBars[],
): BarRows {
  const times = others.flatMap((other) =>
    step && other.step && isSameStep(step, other.step) ? [other.rows.x] : [],
  )
  if (!step || times.length === 0) return { x, start, y }
  const rows: BarRows = { x: [], start: [], y: [] }
  const add = (from: number, to: number, value: number) => {
    rows.start.push(from)
    rows.x.push(to)
    rows.y.push(value)
  }
  for (const [row, end] of x.entries()) {
    let from = start[row]
    if (end - from > step * MAX_STEP_RATIO) {
      // Not just before the end, as of a series that has other times
      const latest = end - step / MAX_STEP_RATIO
      const last = max(times, (all) => all[bisectRight(all, latest) - 1])
      if (last !== undefined && last > from) {
        add(from, last, Number.NaN)
        from = last
      }
    }
    add(from, end, y[row])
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
 * The bar series of one axis in a group for each run.
 *
 * With one run there is one group. With more, those without a run, e.g.
 * measurements, are the first one, as they are not of one of the runs.
 */
export function getBarGroups(
  barSeries: ChartSeries[],
  forecastLegend?: string,
): ChartSeries[][] {
  const keys = getStyledRunKeys(barSeries, forecastLegend)
  const runs = new Set(keys.filter((key) => key !== undefined))
  const groups =
    runs.size > 1
      ? [undefined, ...runs].map((run) =>
          barSeries.filter((_, index) => keys[index] === run),
        )
      : [barSeries]
  return groups.filter((group) => group.length > 0)
}

/**
 * How many of the groups have solid bars: that of the first run, and that of the
 * measurements before it. The others have a light fill with a line around it.
 */
export const countSolidGroups = (
  groups: ChartSeries[][],
  forecastLegend?: string,
): number => {
  // Of all series, as a few alone do not say what is a run
  const [key] = getStyledRunKeys(groups.flat(), forecastLegend)
  return groups.length > 1 && key === undefined ? 2 : 1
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
