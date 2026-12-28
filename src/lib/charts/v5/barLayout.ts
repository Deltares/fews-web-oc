import type { ChartSeries } from '@/lib/charts/types/ChartSeries'
import { getNameWithoutRun } from '@/lib/runs/displayRuns'
import type { Series } from '@/lib/timeseries/timeSeries'
import { getGroupBarRows, getStep, type BarRows } from './barRows'

/** The part of an interval beside its bars */
const PADDING = 0.1
const MIN_PADDING = 0.02

/** The part of its place that a bar has when bars next to it have an outline */
const OUTLINED_PART = 0.8

/** With more in view, bars next to each other are about 2 pixels or less */
const MAX_GROUPED_BARS = 500

/** Below this part of the intervals, other bars are hardly ever beside a bar */
const MIN_SHARED_PART = 0.1

/** Steps that differ less are the same, e.g. of months */
const MAX_STEP_RATIO = 1.5

/** Shorter intervals are not divided, as their parts have no whole numbers */
const MIN_DIVIDED_WIDTH = 100

/** The bars of a series, and where in its interval each of them is drawn */
export interface PlacedBars {
  rows: BarRows
  from: number[]
  to: number[]
  /** The part between `from` and `to` that is empty, half of it at each side */
  padding: number
  step: number
  /** Over the bars of another series, as there is no room next to them */
  isOverlaid: boolean
}

export interface BarLayoutOptions {
  resources: Record<string, Series>
  forecastLegend?: string
  isHidden?: (item: ChartSeries) => boolean
  /** The number of these times that are in view */
  countInView?: (times: number[]) => number
}

interface Bars {
  item: ChartSeries
  /** The index of its group */
  group: number
  rows: BarRows
  step: number | undefined
  /** Bars with the same column are of one series, in different runs */
  column: string
  isHidden: boolean
}

/**
 * Where the bars of one axis are drawn. The series with a value in the same
 * interval are next to each other, and one that is alone has the full width.
 *
 * The groups are those of the runs. A series has the same place in each run, so
 * its bars can be compared. Groups without a series in common are over each
 * other, each at full width.
 *
 * Series with another step are not next to each other either: each of their bars
 * has its own interval, with the short ones in front of the long ones.
 */
export function getBarLayout(
  groups: ChartSeries[][],
  options: BarLayoutOptions,
): Map<ChartSeries, PlacedBars> {
  const layout = new Map<ChartSeries, PlacedBars>()
  const bars = groups.map((group, index) => getGroupBars(group, index, options))
  for (const previous of bars.flat()) {
    const source = bars
      .flat()
      .find(({ item }) => item.id === previous.item.previousRunOf)
    if (source) previous.column = source.column
  }
  const sets = mergeWhere(bars, (a, b) =>
    a.some(({ column }) => b.some((other) => other.column === column)),
  )
  for (const set of sets) {
    const grids = mergeWhere(
      set.map((item) => [item]),
      (a, b) => a.some((item) => b.some((other) => isSameGrid(item, other))),
    ).sort((a, b) => getGridStep(b) - getGridStep(a))
    const isWithOutlines = set.some(({ group }) => group !== set[0].group)
    const shortest = grids.map(getGridStep).findLast((step) => step > 0) ?? 0
    let share = 1
    for (const [index, grid] of grids.entries()) {
      // Bars that are as wide would hide those behind them
      const behind = grids[index - 1]
      const isNarrower = behind && getGridStep(grid) <= getGridStep(behind) / 2
      share = !behind || isNarrower ? 1 : share / 2
      // As much room beside a long bar as beside the short ones in front of it
      const step = getGridStep(grid)
      const padding =
        step > 0 ? Math.max(MIN_PADDING, (PADDING * shortest) / step) : PADDING
      placeGrid(grid, { share, padding, isWithOutlines }, options, layout)
    }
  }
  return layout
}

/** The lists together that belong together, in the order of their first ones */
function mergeWhere<T>(
  lists: T[][],
  belongsTo: (a: T[], b: T[]) => boolean,
): T[][] {
  return lists.reduce<T[][]>((merged, list) => {
    const same = merged.filter((other) => belongsTo(other, list))
    if (same.length === 0) return [...merged, list]
    const [first, ...others] = same
    return merged
      .filter((other) => !others.includes(other))
      .map((other) => (other === first ? [...same.flat(), ...list] : other))
  }, [])
}

function getGroupBars(
  group: ChartSeries[],
  groupIndex: number,
  { resources, forecastLegend, isHidden }: BarLayoutOptions,
): Bars[] {
  const rows = getGroupBarRows(group, resources)
  const counts = new Map<string, number>()
  return [...rows].map(([item, itemRows]) => {
    const name = getNameWithoutRun(item, forecastLegend)
    // Two series of one run are never one column, also with the same name
    const count = counts.get(name) ?? 0
    counts.set(name, count + 1)
    return {
      item,
      group: groupIndex,
      rows: itemRows,
      step: getStep(itemRows),
      column: `${count}:${name}`,
      isHidden: !!isHidden?.(item),
    }
  })
}

const getGridStep = (grid: Bars[]) =>
  Math.max(...grid.map(({ step }) => step ?? 0))

/** Whether two series have about the same step, and end at the same times */
function isSameGrid(a: Bars, b: Bars): boolean {
  if (a.step && b.step) {
    const ratio = a.step / b.step
    if (Math.max(ratio, 1 / ratio) > MAX_STEP_RATIO) return false
  }
  const getOverlap = ({ rows }: Bars, { rows: { x } }: Bars) =>
    rows.x.filter((time) => time >= x[0] && time <= x.at(-1)!)
  const overlaps = [getOverlap(a, b), getOverlap(b, a)]
  const [short, long] = overlaps.toSorted((x, y) => x.length - y.length)
  const times = new Set(long)
  return short.filter((time) => times.has(time)).length * 2 >= short.length
}

interface Interval {
  start: number
  columns: string[]
}

/** By end: the shortest interval, and the columns with a value there */
function getIntervals(bars: Bars[]): Map<number, Interval> {
  const intervals = new Map<number, Interval>()
  const order = [...new Set(bars.map(({ column }) => column))]
  const sorted = bars.toSorted(
    (a, b) => order.indexOf(a.column) - order.indexOf(b.column),
  )
  for (const { rows, column } of sorted) {
    for (const [row, end] of rows.x.entries()) {
      if (!Number.isFinite(rows.y[row])) continue
      const { start = -Infinity, columns = [] } = intervals.get(end) ?? {}
      const ownStart = rows.start[row]
      intervals.set(end, {
        // One without a width says nothing about that of the others
        start: ownStart < end ? Math.max(start, ownStart) : start,
        columns: columns.at(-1) === column ? columns : [...columns, column],
      })
    }
  }
  return intervals
}

function placeGrid(
  grid: Bars[],
  size: PlaceSize,
  { countInView = (times) => times.length }: BarLayoutOptions,
  layout: Map<ChartSeries, PlacedBars>,
) {
  const visible = grid.filter(({ isHidden }) => !isHidden)
  const intervals = getIntervals(visible)
  const counts = [...intervals.values()].map(({ columns }) => columns.length)
  const shared = counts.filter((count) => count > 1).length
  const mostColumns = counts.reduce((most, count) => Math.max(most, count), 0)
  const isTooDense =
    shared > MIN_SHARED_PART * counts.length &&
    countInView([...intervals.keys()]) * mostColumns > MAX_GROUPED_BARS

  for (const { item, rows, step, column, isHidden } of grid) {
    const from = [...rows.start]
    const to = [...rows.x]
    for (const [row, end] of rows.x.entries()) {
      const interval = intervals.get(end)
      if (!interval || isHidden || !Number.isFinite(rows.y[row])) continue
      const { columns } = interval
      const place = getPlace(
        // Of the shortest one, else a bar after a gap is over those of others
        Math.max(rows.start[row], interval.start),
        end,
        isTooDense ? 0 : columns.indexOf(column),
        isTooDense ? 1 : columns.length,
        size,
      )
      from[row] = place.from
      to[row] = place.to
    }
    layout.set(item, {
      rows,
      from,
      to,
      padding: size.padding,
      step: step ?? 0,
      isOverlaid: isTooDense && !isHidden && column !== visible[0].column,
    })
  }
}

interface PlaceSize {
  /** The part of an interval that all its bars together have */
  share: number
  padding: number
  isWithOutlines: boolean
}

/**
 * The place of one of the columns in an interval, with the empty part that the
 * mark leaves beside the bar. So the places of bars that touch each other are
 * partly over each other.
 */
function getPlace(
  start: number,
  end: number,
  index: number,
  count: number,
  { share, padding, isWithOutlines }: PlaceSize,
) {
  const width = (end - start) * share
  if (width < MIN_DIVIDED_WIDTH) return { from: start, to: end }
  const left = start + (end - start - width) / 2
  const column = (1 - padding) / count
  const center = padding / 2 + column * (index + 0.5)
  const bar = column * (isWithOutlines && count > 1 ? OUTLINED_PART : 1)
  const half = bar / (1 - padding) / 2
  return {
    from: Math.max(start, Math.round(left + width * (center - half))),
    to: Math.min(end, Math.round(left + width * (center + half))),
  }
}

/** A part of an interval: its bar, or the room beside that */
export interface BarPart {
  start: number
  end: number
  row: number
  isBar: boolean
}

/**
 * The parts of all intervals, without room between them. The library finds the
 * value at a time by what is drawn, so the room beside a bar needs a part too.
 */
export function getBarParts({ rows, from, to }: PlacedBars): BarPart[] {
  return rows.x.flatMap((end, row) => {
    const start = rows.start[row]
    // A bar without a height is nowhere, so it is not divided
    const isWhole = !rows.y[row] || start === end
    if (isWhole) return [{ start, end, row, isBar: true }]
    const parts = [
      { start, end: from[row], row, isBar: false },
      { start: from[row], end: to[row], row, isBar: true },
      { start: to[row], end, row, isBar: false },
    ]
    return parts.filter((part) => part.start < part.end)
  })
}
