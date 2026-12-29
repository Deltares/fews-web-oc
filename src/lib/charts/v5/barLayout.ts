import type { ChartSeries } from '@/lib/charts/types/ChartSeries'
import { getNameWithoutRun, getStyledRunKeys } from '@/lib/runs/displayRuns'
import type { Series } from '@/lib/timeseries/timeSeries'
import { createSeriesLookup } from '@/lib/series/seriesHeaderName'
import { getItemPlace, groupRunLines } from './runStyles'
import { getAxisBarRows, getStep, isSameStep, type BarRows } from './barRows'

/** The part of an interval beside its bars */
const PADDING = 0.1
const MIN_PADDING = 0.02

/** The part of its place that a bar has when bars next to it have an outline */
const OUTLINED_PART = 0.8

/** Narrower bars next to each other can not be read, in pixels */
const MIN_BAR_WIDTH = 2
interface BarSize {
  /** The width of the line around a light bar, in pixels */
  lineWidth: number
  /**
   * How much narrower the bar of each next run is at each side, as a part of its
   * width: about 2 pixels. So the sides of equal bars are not one line.
   */
  inset: number
}
/**
 * By the least width of the bars. The lines of narrow bars would be one area,
 * that hides what is under it, so those are thinner.
 */
const BAR_SIZES: (BarSize & { bar: number })[] = [
  { bar: 80, lineWidth: 1, inset: 0.025 },
  { bar: 40, lineWidth: 1, inset: 0.05 },
  { bar: 20, lineWidth: 1, inset: 0.08 },
  { bar: 10, lineWidth: 1, inset: 0.12 },
  { bar: 4, lineWidth: 1, inset: 0 },
  { bar: 1.5, lineWidth: 0.5, inset: 0 },
  { bar: 0, lineWidth: 0.1, inset: 0 },
]
/** At each side, however many runs there are */
const MAX_INSET = 0.35
/** Around these widths nothing changes, else it could go back and forth */
const WIDTH_MARGIN = 0.2
/** About that of a chart, before it is drawn */
const DEFAULT_PLOT_WIDTH = 1000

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
  lineWidth: number
  /** So narrow that there can be thousands of them */
  isNarrow: boolean
}

export interface BarLayoutOptions {
  resources: Record<string, Series>
  forecastLegend?: string
  isHidden?: (item: ChartSeries) => boolean
  /** The times that are in view; in the brush bars never have enough room */
  view?: [start: number, end: number] | 'brush'
  /** In pixels */
  plotWidth?: number
}

interface Bars {
  item: ChartSeries
  /** The index of its group */
  group: number
  rows: BarRows
  step: number
  /** Bars with the same column are of one series, in different runs */
  column: string
  /** The same for a hindcast and a forecast of one run, and only for those */
  line: string
  /** Shown or not: only the place of the others depends on that */
  isHidden: boolean
}

interface Space extends BarSize {
  /** For the series next to each other; else all bars are over each other */
  hasRoom: boolean
}

/** How many bars there are at a time, with those that are hidden */
interface Crowd {
  items: ChartSeries[]
  /** Those that are over another one when all have the same place */
  upper: Set<ChartSeries>
  /** Of the bars together, in milliseconds */
  width: number
  period: [start: number, end: number]
  /** Different series; the runs of one are over each other */
  columns: number
  /** The runs of each column, in their order */
  runs: Map<string, number[]>
}

interface BarLayout {
  bars: Map<ChartSeries, PlacedBars>
  crowds: Crowd[]
  /** For each crowd */
  spaces: Space[]
}

/**
 * Where the bars of one axis are drawn. The runs of a series are always over each
 * other. Different series with a value in the same interval are next to each
 * other, and one that is alone has the full width.
 *
 * Without room for that all bars are over each other. Whether there is room does
 * not depend on what is hidden, so a click in the legend never changes how the
 * others look.
 *
 * Series with another step are not next to each other: each of their bars has
 * its own interval, with the short ones in front of the long ones.
 */
export const getBarLayout = (
  groups: ChartSeries[][],
  options: BarLayoutOptions,
): Map<ChartSeries, PlacedBars> => createBarLayout(groups, options).bars

function createBarLayout(
  groups: ChartSeries[][],
  options: BarLayoutOptions,
  before: Space[] = [],
): BarLayout {
  const placed = new Map<ChartSeries, PlacedBars>()
  const rows = getAxisBarRows(groups.flat(), options.resources)
  const columns = getColumns(groups, options)
  const items = groups.flat()
  const runKeys = getStyledRunKeys(items, options.forecastLegend)
  const bars = groups.flatMap((group, index) =>
    group.map((item): Bars => {
      const itemRows = rows.get(item)!
      return {
        item,
        group: index,
        rows: itemRows,
        step: getStep(itemRows) ?? 0,
        column: columns.get(item)!,
        line: runKeys[items.indexOf(item)] ?? `${items.indexOf(item)}:`,
        isHidden: !!options.isHidden?.(item),
      }
    }),
  )
  for (const previous of bars) {
    const source = bars.find(
      ({ item }) => item.id === previous.item.previousRunOf,
    )
    if (source) previous.column = source.column
  }
  for (const { item, rows, step } of bars) {
    const { start: from, x: to } = rows
    const whole = { from, to, padding: PADDING, step }
    placed.set(item, {
      rows,
      ...whole,
      isOverlaid: false,
      lineWidth: 1,
      isNarrow: false,
    })
  }
  // One that has no bars has no say in the place of the others
  const drawn = bars.filter(
    ({ step, rows }) => step > 0 && rows.y.some(Number.isFinite),
  )
  const crowds = getGrids(drawn).map(({ bars, share }) => getCrowd(bars, share))
  const spaces = getSpaces(crowds, options, before)
  const grids = getGrids(drawn.filter(({ isHidden }) => !isHidden))
  const shortest = grids.at(-1)?.step ?? 0
  for (const { bars, share, step } of grids) {
    const crowd = crowds.findIndex(({ items }) => items.includes(bars[0].item))
    // As much room beside a long bar as beside the short ones in front of it
    const padding = Math.max(MIN_PADDING, (PADDING * shortest) / step)
    const { runs } = crowds[crowd]
    placeGrid(bars, { share, padding, runs, ...spaces[crowd] }, placed)
  }
  for (const [index, { items, upper }] of crowds.entries()) {
    const { hasRoom, lineWidth } = spaces[index]
    for (const item of items) {
      const isOverlaid = !hasRoom && upper.has(item)
      const isNarrow = lineWidth < 1
      placed.set(item, {
        ...placed.get(item)!,
        isOverlaid,
        lineWidth,
        isNarrow,
      })
    }
  }
  return { bars: placed, crowds, spaces }
}

interface Grid {
  bars: Bars[]
  step: number
  /** The part of an interval that all its bars together have */
  share: number
}

/** The bars that can be next to each other, the long ones first */
function getGrids(bars: Bars[]): Grid[] {
  const grids = mergeWhere(
    bars.map((item) => [item]),
    (a, b) => a.some((item) => b.some((other) => isSameGrid(item, other))),
  ).sort((a, b) => getGridStep(b) - getGridStep(a))
  let share = 1
  return grids.map((bars, index) => {
    const step = getGridStep(bars)
    // Bars that are as wide would hide those behind them
    const behind = grids[index - 1]
    share = !behind || step <= getGridStep(behind) / 2 ? 1 : share / 2
    return { bars, step, share }
  })
}

/** Not those that only have a few values in common, as a forecast that follows */
function getUpperItems(bars: Bars[]): Set<ChartSeries> {
  const ends = bars.map(
    ({ rows: { x, y } }) =>
      new Set(x.filter((_, row) => Number.isFinite(y[row]))),
  )
  const isOver = (own: Set<number>, lower: Set<number>) =>
    [...own].filter((end) => lower.has(end)).length >
    MIN_SHARED_PART * Math.min(own.size, lower.size)
  const upper = bars.filter((_, index) =>
    ends.slice(0, index).some((lower) => isOver(ends[index], lower)),
  )
  return new Set(upper.map(({ item }) => item))
}

function getCrowd(bars: Bars[], share: number): Crowd {
  const countColumns = () => {
    const intervals = [...getIntervals(bars, true).values()]
    const counts = intervals.map(({ columns }) => columns.length)
    const shared = counts.filter((columns) => columns > 1).length
    if (shared <= MIN_SHARED_PART * counts.length) return 1
    return counts.reduce((most, columns) => Math.max(most, columns), 1)
  }
  const runs = new Map<string, number[]>()
  for (const { column, group } of bars.toSorted((a, b) => a.group - b.group))
    runs.set(column, [...new Set([...(runs.get(column) ?? []), group])])
  const starts = bars.map(({ rows }) => rows.start[0])
  const ends = bars.map(({ rows }) => rows.x.at(-1)!)
  return {
    items: bars.map(({ item }) => item),
    upper: getUpperItems(bars),
    width: getGridStep(bars) * share,
    period: [Math.min(...starts), Math.max(...ends)],
    columns: countColumns(),
    runs,
  }
}

/** The width in pixels of a time on the axis; none in the brush */
function getPixels(
  time: number,
  { view, plotWidth = DEFAULT_PLOT_WIDTH }: BarLayoutOptions,
  [first, last]: [start: number, end: number] = [0, Infinity],
): number {
  if (view === 'brush') return 0
  const [start, end] = view ?? [-Infinity, Infinity]
  const from = Number.isFinite(start) ? start : first
  const to = Number.isFinite(end) ? end : last
  return to > from ? (time / (to - from)) * plotWidth : Infinity
}

/** The spaces before are those of the same series, when there are any */
function getSpaces(
  crowds: Crowd[],
  options: BarLayoutOptions,
  before: Space[],
): Space[] {
  const isKnown = before.length === crowds.length
  return crowds.map(({ width, period, columns }, index) => {
    const pixels = getPixels(width, options, period)
    const last = isKnown ? before[index] : undefined
    const isWide = (count: number, least: number, wasWide?: boolean) => {
      const margin = wasWide ? -WIDTH_MARGIN : WIDTH_MARGIN
      return pixels / count >= least + (last && least > 0 ? margin : 0)
    }
    const hasRoom =
      columns === 1 || isWide(columns, MIN_BAR_WIDTH, last?.hasRoom)
    const lastSize = BAR_SIZES.findIndex(
      ({ lineWidth, inset }) =>
        lineWidth === last?.lineWidth && inset === last.inset,
    )
    const { lineWidth, inset } = BAR_SIZES.find(({ bar }, size) =>
      isWide(hasRoom ? columns : 1, bar, lastSize >= 0 && lastSize <= size),
    )!
    return { hasRoom, lineWidth, inset }
  })
}

interface CachedLayout {
  input: unknown[]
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
  const isSame = (a: unknown[], b: unknown[]) =>
    a.length === b.length && a.every((value, index) => value === b[index])

  const ofOwner = layouts.get(owner) ?? new Map<string, CachedLayout>()
  layouts.set(owner, ofOwner)
  const cached = ofOwner.get(axisId)
  if (
    cached &&
    isSame(cached.input, input) &&
    isSame(
      cached.layout.spaces.flatMap(Object.values),
      getSpaces(cached.layout.crowds, options, cached.layout.spaces).flatMap(
        Object.values,
      ),
    )
  ) {
    // The items can be copies of those before
    const bars = [...cached.layout.bars.values()]
    return new Map(items.map((item, index) => [item, bars[index]]))
  }
  const layout = createBarLayout(groups, options, cached?.layout.spaces)
  ofOwner.set(axisId, { input, layout })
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

interface Column {
  id: string
  place: string
  /** Of its series, without the number of a run */
  names: Set<string>
  groups: Set<ChartSeries[]>
}

/**
 * The column of each series: the same one for what is one series in the runs,
 * as a hindcast and its forecast. Of several with one place those with the same
 * name are together.
 */
function getColumns(
  groups: ChartSeries[][],
  { resources, forecastLegend }: BarLayoutOptions,
): Map<ChartSeries, string> {
  const getSeries = createSeriesLookup(resources)
  const columns: Column[] = []
  const result = new Map<ChartSeries, string>()
  const all = groups.flat()
  const runKeys = getStyledRunKeys(all, forecastLegend)
  for (const group of groups) {
    // Measurements are never one series with those of a run
    const hasRun = group.some((item) => runKeys[all.indexOf(item)])
    const lines = groupRunLines(group, getSeries).map((items) => ({
      items,
      place: `${hasRun}:${getItemPlace(items[0], getSeries)}`,
      names: items.map((item) => getNameWithoutRun(item, forecastLegend)),
    }))
    const add = ({ items, names }: (typeof lines)[number], column: Column) => {
      column.groups.add(group)
      for (const name of names) column.names.add(name)
      for (const item of items) result.set(item, column.id)
    }
    const findFree = (place: string, names?: string[]) =>
      columns.find(
        (column) =>
          column.place === place &&
          !column.groups.has(group) &&
          (!names || names.some((name) => column.names.has(name))),
      )
    const others = lines.filter((line) => {
      const column = findFree(line.place, line.names)
      if (column) add(line, column)
      return !column
    })
    for (const line of others) {
      let column = findFree(line.place)
      if (!column) {
        const id = `${columns.length}`
        const { place } = line
        column = { id, place, names: new Set(), groups: new Set() }
        columns.push(column)
      }
      add(line, column)
    }
  }
  return result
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

/** A value of one of the series of a run that have one column */
interface OwnValue {
  item: ChartSeries
  line: string
  value: number
  /** The last time of the series, which is that of a forecast and not a hindcast */
  last: number
}

interface Interval {
  start: number
  columns: string[]
  /** By run and column */
  own: Map<string, OwnValue[]>
}

const getOwnKey = ({ group, column }: Bars) => `${group}:${column}`

/** By end: the shortest interval, and the columns with a value there */
function getIntervals(bars: Bars[], hasRoom: boolean): Map<number, Interval> {
  const intervals = new Map<number, Interval>()
  const order = [...new Set(bars.map(({ column }) => column))]
  const sorted = bars.toSorted(
    (a, b) => order.indexOf(a.column) - order.indexOf(b.column),
  )
  for (const item of sorted) {
    const { rows } = item
    const column = hasRoom ? item.column : ''
    const key = getOwnKey(item)
    for (const [row, end] of rows.x.entries()) {
      if (!Number.isFinite(rows.y[row])) continue
      const {
        start = -Infinity,
        columns = [],
        own = new Map<string, OwnValue[]>(),
      } = intervals.get(end) ?? {}
      if (!columns.includes(column)) columns.push(column)
      const ownValue = {
        item: item.item,
        line: item.line,
        value: rows.y[row],
        last: rows.x.at(-1)!,
      }
      own.set(key, [...(own.get(key) ?? []), ownValue])
      const ownStart = rows.start[row]
      // One without a width says nothing about that of the others
      const latest = ownStart < end ? Math.max(start, ownStart) : start
      intervals.set(end, { start: latest, columns, own })
    }
  }
  return intervals
}

/**
 * The bars of a run that are drawn at one time and place. A forecast can start at
 * the end of its hindcast: of equal values only that of the forecast is drawn,
 * other ones are next to each other, as a solid bar would hide a value.
 */
const getDrawn = (all: OwnValue[]): OwnValue[] =>
  all.filter(
    (own) =>
      !all.some(
        (other) =>
          other.line === own.line &&
          other.value === own.value &&
          other.last > own.last,
      ),
  )

interface PlaceSize extends Pick<Grid, 'share'>, Pick<Crowd, 'runs'>, Space {
  padding: number
}

/** Which part of an interval a bar has, and of how many; undefined without a bar */
function getPart({ columns, own }: Interval, bars: Bars, hasRoom: boolean) {
  const drawn = getDrawn(own.get(getOwnKey(bars))!)
  const part = drawn.findIndex(({ item }) => item === bars.item)
  if (part < 0) return
  const index = columns.indexOf(hasRoom ? bars.column : '')
  return hasRoom
    ? {
        index: index * drawn.length + part,
        count: columns.length * drawn.length,
      }
    : { index, count: columns.length }
}

/** How much narrower a bar is at each side, as a part of its width */
function getMargin(
  { group, column }: Bars,
  { runs, hasRoom, inset }: PlaceSize,
): number {
  if (!hasRoom) return 0
  // By the place of its run in the whole chart, shown or not
  const ofSeries = runs.get(column)!
  const step = Math.min(inset, MAX_INSET / Math.max(1, ofSeries.length - 1))
  return ofSeries.indexOf(group) * step
}

function placeGrid(
  grid: Bars[],
  size: PlaceSize,
  placed: Map<ChartSeries, PlacedBars>,
) {
  const { share, padding, hasRoom } = size
  const intervals = getIntervals(grid, hasRoom)
  const isWithOutlines = new Set(grid.map(({ group }) => group)).size > 1
  for (const bars of grid) {
    const { item, rows } = bars
    const margin = getMargin(bars, size)
    const from = [...rows.start]
    const to = [...rows.x]
    for (const [row, end] of rows.x.entries()) {
      const interval = intervals.get(end)
      if (!interval || !Number.isFinite(rows.y[row])) continue
      const part = getPart(interval, bars, hasRoom)
      if (!part) {
        // Without a bar, but with its value in the tooltip
        from[row] = end
        continue
      }
      const place = getPlace(
        // Of the shortest one, else a bar after a gap is over those of others
        Math.max(rows.start[row], interval.start),
        end,
        part.index,
        part.count,
        { share, padding, isWithOutlines },
      )
      const side = Math.round((place.to - place.from) * margin)
      from[row] = place.from + side
      to[row] = place.to - side
    }
    placed.set(item, { ...placed.get(item)!, from, to, padding })
  }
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
  {
    share,
    padding,
    isWithOutlines,
  }: { share: number; padding: number; isWithOutlines: boolean },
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
