import type { ChartSeries } from '@/lib/charts/types/ChartSeries'
import { getNameWithoutRun } from '@/lib/runs/displayRuns'
import type { Series } from '@/lib/timeseries/timeSeries'
import { bisectLeft, bisectRight } from 'd3'
import { getAxisBarRows, getStep, isSameStep, type BarRows } from './barRows'

/** The part of an interval beside its bars */
const PADDING = 0.1
const MIN_PADDING = 0.02

/** The part of its place that a bar has when bars next to it have an outline */
const OUTLINED_PART = 0.8

/** With more in view, bars next to each other are about 2 pixels or less */
const MAX_GROUPED_BARS = 500

/** Below this part of the intervals, other bars are hardly ever beside a bar */
const MIN_SHARED_PART = 0.1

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
  /** The times that are in view; in the brush bars never have enough room */
  view?: [start: number, end: number] | 'brush'
}

interface Bars {
  item: ChartSeries
  /** The index of its group */
  group: number
  rows: BarRows
  step: number
  /** Bars with the same column are of one series, in different runs */
  column: string
  isHidden: boolean
}

/** How many bars can be next to each other, at the times of a grid */
interface Crowd {
  /** In order of time */
  times: number[]
  mostColumns: number
}

interface BarLayout {
  bars: Map<ChartSeries, PlacedBars>
  crowds: Crowd[]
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
export const getBarLayout = (
  groups: ChartSeries[][],
  options: BarLayoutOptions,
): Map<ChartSeries, PlacedBars> => createBarLayout(groups, options).bars

function createBarLayout(
  groups: ChartSeries[][],
  options: BarLayoutOptions,
): BarLayout {
  const layout: BarLayout = { bars: new Map(), crowds: [] }
  const rows = getAxisBarRows(groups.flat(), options.resources)
  const bars = groups.map((group, index) =>
    getGroupBars(group, index, rows, options),
  )
  for (const previous of bars.flat()) {
    const source = bars
      .flat()
      .find(({ item }) => item.id === previous.item.previousRunOf)
    if (source) previous.column = source.column
  }
  for (const { item, rows, step } of bars.flat()) {
    const { start: from, x: to } = rows
    const whole = { from, to, padding: PADDING, step, isOverlaid: false }
    layout.bars.set(item, { rows, ...whole })
  }
  // One that is hidden or that has no bars has no say in the place of the others
  const sets = mergeWhere(bars, (a, b) =>
    a.some(({ column }) => b.some((other) => other.column === column)),
  )
    .map((set) =>
      set.filter(
        ({ step, isHidden, rows }) =>
          step > 0 && !isHidden && rows.y.some(Number.isFinite),
      ),
    )
    .filter((set) => set.length > 0)
  for (const set of sets) {
    const grids = mergeWhere(
      set.map((item) => [item]),
      (a, b) => a.some((item) => b.some((other) => isSameGrid(item, other))),
    ).sort((a, b) => getGridStep(b) - getGridStep(a))
    const isWithOutlines = set.some(({ group }) => group !== set[0].group)
    const shortest = getGridStep(grids.at(-1)!)
    let share = 1
    for (const [index, grid] of grids.entries()) {
      // Bars that are as wide would hide those behind them
      const behind = grids[index - 1]
      const step = getGridStep(grid)
      share = !behind || step <= getGridStep(behind) / 2 ? 1 : share / 2
      // As much room beside a long bar as beside the short ones in front of it
      const padding = Math.max(MIN_PADDING, (PADDING * shortest) / step)
      placeGrid(grid, { share, padding, isWithOutlines }, options, layout)
    }
  }
  return layout
}

/** The number of these times, in their order, that are in view */
export function countInView(
  times: number[],
  view: BarLayoutOptions['view'] = [-Infinity, Infinity],
): number {
  if (view === 'brush') return Infinity
  const [start, end] = view
  return bisectRight(times, end) - bisectLeft(times, start)
}

const isCrowded = (
  { times, mostColumns }: Crowd,
  view: BarLayoutOptions['view'],
) => countInView(times, view) * mostColumns > MAX_GROUPED_BARS

interface CachedLayout {
  input: unknown[]
  crowded: boolean[]
  layout: BarLayout
}

const layouts = new WeakMap<object, Map<string, CachedLayout>>()

/**
 * As `getBarLayout`, but the bars are the same objects as before when nothing
 * is drawn otherwise, as while a chart is zoomed. For one axis of one owner.
 */
export function getCachedBarLayout(
  owner: object,
  axisId: string,
  groups: ChartSeries[][],
  options: BarLayoutOptions,
): Map<ChartSeries, PlacedBars> {
  const items = groups.flat()
  const input = [
    options.forecastLegend,
    ...groups.flatMap((group, index) =>
      group.flatMap((item) => {
        const { data, lastUpdated } = options.resources[item.dataResources[0]]
        return [
          index,
          item.id,
          item.name,
          item.taskRunId,
          item.previousRunOf,
          !!options.isHidden?.(item),
          data,
          data?.length,
          lastUpdated?.getTime(),
        ]
      }),
    ),
  ]
  const getCrowded = ({ crowds }: BarLayout) =>
    crowds.map((crowd) => isCrowded(crowd, options.view))
  const isSame = (a: unknown[], b: unknown[]) =>
    a.length === b.length && a.every((value, index) => value === b[index])

  const ofOwner = layouts.get(owner) ?? new Map<string, CachedLayout>()
  layouts.set(owner, ofOwner)
  const cached = ofOwner.get(axisId)
  if (
    cached &&
    isSame(cached.input, input) &&
    isSame(cached.crowded, getCrowded(cached.layout))
  ) {
    // The items can be copies of those before
    const bars = [...cached.layout.bars.values()]
    return new Map(items.map((item, index) => [item, bars[index]]))
  }
  const layout = createBarLayout(groups, options)
  ofOwner.set(axisId, { input, crowded: getCrowded(layout), layout })
  return layout.bars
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
  rows: Map<ChartSeries, BarRows>,
  { forecastLegend, isHidden }: BarLayoutOptions,
): Bars[] {
  const counts = new Map<string, number>()
  return group.map((item) => {
    const itemRows = rows.get(item)!
    const name = getNameWithoutRun(item, forecastLegend)
    // Two series of one run are never one column, also with the same name
    const count = counts.get(name) ?? 0
    counts.set(name, count + 1)
    return {
      item,
      group: groupIndex,
      rows: itemRows,
      step: getStep(itemRows) ?? 0,
      column: `${count}:${name}`,
      isHidden: !!isHidden?.(item),
    }
  })
}

const getGridStep = (grid: Bars[]) => Math.max(...grid.map(({ step }) => step))

/** Whether two series have about the same step, and end at the same times */
function isSameGrid(a: Bars, b: Bars): boolean {
  if (!isSameStep(a.step, b.step)) return false
  // The bars of the one that end in the period of the bars of the other
  const getOverlap = ({ rows }: Bars, { rows: { x, start } }: Bars) =>
    rows.x.filter(
      (time) => time === x[0] || (time > start[0] && time <= x.at(-1)!),
    )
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
  { view }: BarLayoutOptions,
  layout: BarLayout,
) {
  const intervals = getIntervals(grid)
  const counts = [...intervals.values()].map(({ columns }) => columns.length)
  const shared = counts.filter((count) => count > 1).length
  const mostColumns = counts.reduce((most, count) => Math.max(most, count), 0)
  let isTooDense = false
  if (shared > MIN_SHARED_PART * counts.length) {
    const times = [...intervals.keys()].sort((a, b) => a - b)
    const crowd = { times, mostColumns }
    layout.crowds.push(crowd)
    isTooDense = isCrowded(crowd, view)
  }

  for (const { item, rows, step, column } of grid) {
    const from = [...rows.start]
    const to = [...rows.x]
    for (const [row, end] of rows.x.entries()) {
      const interval = intervals.get(end)
      if (!interval || !Number.isFinite(rows.y[row])) continue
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
    layout.bars.set(item, {
      rows,
      from,
      to,
      padding: size.padding,
      step,
      isOverlaid: isTooDense && column !== grid[0].column,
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
