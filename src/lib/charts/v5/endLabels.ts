import { bisectLeft, bisector, bisectRight, minIndex } from 'd3'
import type { ChartConfig } from '@/lib/charts/types/ChartConfig'
import type { ChartSeries } from '@/lib/charts/types/ChartSeries'
import { isReliableData } from '@/lib/charts/dataFromResources'
import type { Series } from '@/lib/timeseries/timeSeries'
import type { SeriesData } from '@/lib/timeseries/types/SeriesData'
import { getResources } from './chartMarks'
import { getYScaleId, getYScales } from './yScales'

/** Where the number of a run starts, as an option of the text mark of the library */
export interface EndLabel {
  id: string
  text: string
  yScale: string
  time: number
  value: number
  /** From that point, in pixels */
  dx: number
  dy: number
  color: string | undefined
}

/** A label of T0 along its line */
export interface UprightLabel {
  id: string
  text: string
  time: number
  /** Its top on the scale for labels: 1 at the top of the plot */
  height: number
  side: 'left' | 'right'
  color: string
}

/** A line in the plot, of a run or of measurements */
export interface PlotLine {
  /** The same for a hindcast and its forecast; undefined without a run */
  id?: string
  yScale: string
  /** The values of the line in view, the last one is its end */
  points: LinePoint[]
  /** Drawn as dots, without a line between them */
  isDots?: boolean
}

export interface LineEnd extends PlotLine {
  id: string
  text: string
  color: string | undefined
}

export interface LinePoint {
  time: number
  value: number
  /** Values are missing before it, so there is no line to it */
  isAfterGap?: boolean
}

export const END_LABEL_SIZE = 12
/** The height of a row of labels, so that they do not touch */
export const ROW = 14
const GAP = 4
/** Half the width of a dot */
const DOT = 3

const isValue = (event: SeriesData) =>
  event.x !== null &&
  event.y !== null &&
  Number.isFinite(event.y) &&
  isReliableData(event)

/** The values that are in view, and where some are missing */
function getPoints(
  data: SeriesData[],
  [start, end]: [number, number],
): LinePoint[] {
  const times = data.map(({ x }) => Number(x))
  const events = data.slice(bisectLeft(times, start), bisectRight(times, end))
  return events.flatMap((event, index) => {
    if (!isValue(event)) return []
    const point = { time: Number(event.x), value: event.y! }
    const isAfterGap = index > 0 && !isValue(events[index - 1])
    return [isAfterGap ? { ...point, isAfterGap } : point]
  })
}

/** Of an ensemble the member in the middle */
function findPoints(
  item: ChartSeries,
  resources: Record<string, Series>,
  view: [number, number],
): LinePoint[] | undefined {
  const lines = getResources(item.dataResources[0], resources)
    .map(({ data }) => getPoints(data ?? [], view))
    .filter((points) => points.length > 0)
  const time = Math.max(...lines.map((points) => points.at(-1)!.time))
  const last = lines
    .filter((points) => points.at(-1)!.time === time)
    .toSorted((a, b) => a.at(-1)!.value - b.at(-1)!.value)
  return last.at(Math.floor(last.length / 2))
}

interface ShownLine extends PlotLine {
  item: ChartSeries
}

/** The lines that are in view, also those without a run, and measurements as dots */
export function getPlotLines(
  config: ChartConfig,
  resources: Record<string, Series>,
  view: [number, number],
  isHidden: (item: ChartSeries, index: number) => boolean,
): ShownLine[] {
  const yScales = getYScales(config.yAxis)
  return config.series.flatMap((item, index) => {
    if (item.type !== 'line' && item.type !== 'marker') return []
    if (item.visibleInPlot === false || isHidden(item, index)) return []
    const points = findPoints(item, resources, view)
    if (!points) return []
    const id = item.runLine && `end-label:${item.runLine.line}`
    const isDots = item.type === 'marker'
    return [{ id, item, points, isDots, yScale: getYScaleId(item, yScales) }]
  })
}

/** The end in view of each line of a run, once for a hindcast and its forecast */
export function getLineEnds(lines: ShownLine[]): LineEnd[] {
  const ends = new Map<string, LineEnd>()
  for (const { id, item, points, isDots, yScale } of lines) {
    if (!id || !item.runLine || isDots) continue
    const known = ends.get(id)
    if (known && known.points.at(-1)!.time >= points.at(-1)!.time) continue
    const { stroke } = item.style
    ends.set(id, {
      points,
      id,
      text: item.runLine.text,
      yScale,
      color: typeof stroke === 'string' ? stroke : undefined,
    })
  }
  return [...ends.values()]
}

export interface EndLabelOptions {
  /** A place in the plot, in pixels */
  project: (point: LinePoint, yScale: string) => Point
  measure: (text: string) => number
  plot: Box
  /** What a label may not lie on, as the names of levels or a button */
  obstacles?: Box[]
  /** All lines in the plot; one without a number is as good a line to read it at */
  plotLines?: PlotLine[]
  /** Where the numbers are now: they stay while that is still right */
  previous?: EndLabel[]
}

interface Point {
  x: number
  y: number
}

export interface Box extends Point {
  width: number
  height: number
}

interface PathPoint extends Point {
  isAfterGap?: boolean
}

/** In pixels, from left to right */
type Path = PathPoint[]

interface OtherLine {
  id?: string
  path: Path
}

interface Line extends OtherLine {
  end: LineEnd
  width: number
}

interface Place {
  left: number
  /** The middle */
  y: number
  /** The best place has the least */
  cost: number
}

/** Between a text and its line: with more it does not look as one of them */
const MAX_GAP = 8
/** Around the middle of a row, without the room between two rows */
const HALF_TEXT = 5
/** Up and down beside the end */
const END_OFFSETS = [0, 4, -4, 8, -8, 12, -12]
/** Between two places along a line */
const STEP = 12
const COSTS = {
  /** For each pixel from the end, so near it when that is free */
  distance: 0.2,
  notAtEnd: 20,
  above: 0,
  below: 2,
  beside: 4,
  /** A line through the text */
  crossed: 15,
}

/**
 * The number of each run beside its own line: at its end, or else at the nearest
 * place along the line that is free. A number that would be nearer to another line
 * than to its own is left out, as it would say something that is not true.
 */
export function placeEndLabels(
  ends: LineEnd[],
  {
    project,
    measure,
    plot,
    obstacles = [],
    plotLines = ends,
    previous = [],
  }: EndLabelOptions,
): EndLabel[] {
  const getPath = ({ points, yScale, isDots }: PlotLine): Path => {
    const path = points.map((point) => ({
      ...project(point, yScale),
      isAfterGap: point.isAfterGap,
    }))
    return isDots ? joinDots(path) : path
  }
  const lines = ends.map((end): Line => ({
    end,
    id: end.id,
    path: getPath(end),
    width: measure(end.text),
  }))
  const paths = plotLines.map((line): OtherLine => ({
    id: line.id,
    path: getPath(line),
  }))
  const taken = [...obstacles]
  const isFree = (line: Line, place: Place) => {
    const box = getBox(line, place)
    return (
      isInside(box, plot) &&
      !taken.some((other) => overlaps(box, other)) &&
      isNearest(
        line,
        place,
        paths.filter(({ id }) => id !== line.id),
      )
    )
  }
  /** From places with the least cost first, as most of them need no look then */
  function findBest(line: Line, all: Place[]): Place | undefined {
    let best: Place | undefined
    for (const place of all) {
      if (best && place.cost >= best.cost) break
      if (!isFree(line, place)) continue
      const crossed = isCrossed(line, place, paths) ? COSTS.crossed : 0
      const cost = place.cost + crossed
      if (!best || cost < best.cost) best = { ...place, cost }
    }
    return best
  }
  const places = new Map<Line, Place>()
  function take(line: Line, place: Place | undefined) {
    if (!place) return
    places.set(line, place)
    taken.push(getBox(line, place))
  }

  for (const line of lines) {
    const label = previous.find(({ id }) => id === line.id)
    if (!label) continue
    const { x, y } = project(label, line.end.yScale)
    const place = { left: x + label.dx, y: y + label.dy, cost: 0 }
    if (isFree(line, place) && !isCrossed(line, place, paths)) take(line, place)
  }
  for (const line of lines) {
    if (places.has(line)) continue
    const all = [...getEndPlaces(line, plot), ...getLinePlaces(line, plot)]
    take(
      line,
      findBest(
        line,
        all.toSorted((a, b) => a.cost - b.cost),
      ),
    )
  }
  return lines.flatMap((line) => {
    const place = places.get(line)
    return place ? [toLabel(line, place)] : []
  })
}

/** Dots with no room for a number between them as a line, others by themselves */
function joinDots(path: Path): Path {
  const isJoined = (a?: Point, b?: Point) => a && b && b.x - a.x <= ROW
  return path.flatMap(({ x, y }, index) => [
    ...(isJoined(path[index - 1], path[index])
      ? []
      : [{ x: x - DOT, y, isAfterGap: true }]),
    { x, y },
    ...(isJoined(path[index], path[index + 1]) ? [] : [{ x: x + DOT, y }]),
  ])
}

/** Beside the end of a line that has room there */
function getEndPlaces({ path, width }: Line, plot: Box): Place[] {
  const { x, y } = path.at(-1)!
  if (x + GAP + width > plot.x + plot.width) return []
  return END_OFFSETS.map((offset) => ({
    left: x + GAP,
    y: y + offset,
    cost: Math.abs(offset),
  }))
}

/** Around a line, from its end to its start */
function getLinePlaces({ path, width }: Line, plot: Box): Place[] {
  const places: Place[] = []
  const last = path.at(-1)!.x
  const end = Math.min(last, plot.x + plot.width - 2 - width / 2)
  const up = HALF_TEXT + GAP
  const beside = width / 2 + GAP
  for (let x = end; x >= path[0].x; x -= STEP) {
    const y = getHeight(path, x)
    if (y === undefined) continue
    const cost = COSTS.notAtEnd + COSTS.distance * (end - x)
    const left = x - width / 2
    places.push(
      { left, y: y - up, cost: cost + COSTS.above },
      { left, y: y + up, cost: cost + COSTS.below },
      // Of a steep line
      { left: left + beside, y, cost: cost + COSTS.beside },
      { left: left - beside, y, cost: cost + COSTS.beside },
    )
  }
  return places
}

const bisectPoints = bisector((point: Point) => point.x).left

/** The height of a line at a place; undefined where it is not, as in a gap */
function getHeight(path: Path, x: number): number | undefined {
  const index = bisectPoints(path, x)
  const [before, after] = [path[index - 1], path[index]]
  if (!after) return undefined
  if (after.x === x) return after.y
  if (!before || after.isAfterGap) return undefined
  const part = (x - before.x) / (after.x - before.x)
  return before.y + part * (after.y - before.y)
}

const getBox = ({ width }: Line, { left, y }: Place): Box => ({
  x: left,
  y: y - ROW / 2,
  width,
  height: ROW,
})

export const isInside = (box: Box, plot: Box) =>
  box.x >= plot.x &&
  box.x + box.width <= plot.x + plot.width &&
  box.y >= plot.y &&
  box.y + box.height <= plot.y + plot.height

/** The part of a line that is near a text */
const getReach = (path: Path, { left }: Place, width: number) => ({
  from: Math.max(left - ROW, path[0].x),
  to: Math.min(left + width + ROW, path.at(-1)!.x),
})

/** Between a text and a line in pixels, zero when that goes through the text */
function getGap(path: Path, place: Place, width: number): number {
  const { left, y } = place
  const right = left + width
  const { from, to } = getReach(path, place, width)
  let gap = Infinity
  let before: number | undefined
  for (let x = from; x <= to; x += 1) {
    const height = getHeight(path, x)
    if (height !== undefined) {
      const top = Math.min(before ?? height, height)
      const bottom = Math.max(before ?? height, height)
      const across = Math.max(left - x, x - right, 0)
      const along = Math.max(top - y - HALF_TEXT, y - HALF_TEXT - bottom, 0)
      gap = Math.min(gap, Math.hypot(across, along))
    }
    before = height
  }
  return gap
}

/** Whether two lines can not be told apart anywhere near a text */
function isSameNear(path: Path, other: Path, place: Place, width: number) {
  const { from, to } = getReach(path, place, width)
  return [from, (from + to) / 2, to].every((x) => {
    const own = getHeight(path, x) ?? Infinity
    return Math.abs(own - (getHeight(other, x) ?? -Infinity)) <= 1
  })
}

/**
 * Whether a number can only be read as that of its own line. Lines at one place
 * can share it, as they can not be told apart there.
 */
function isNearest(
  { path, width }: Line,
  place: Place,
  others: OtherLine[],
): boolean {
  const own = getGap(path, place, width)
  if (own > MAX_GAP) return false
  return others.every((other) => {
    const gap = getGap(other.path, place, width)
    if (gap >= own + 1) return true
    // One that goes on after the end of its own line is nearer there
    return gap >= own - 1 && isSameNear(path, other.path, place, width)
  })
}

/** Of the others only those at the place of its own line can go through it */
const isCrossed = ({ width }: Line, place: Place, lines: OtherLine[]) =>
  lines.some(({ path }) => getGap(path, place, width) === 0)

/** From the value that is nearest, so it goes with its line in a zoom */
function toLabel({ end, path, width }: Line, { left, y }: Place): EndLabel {
  const { points, ...label } = end
  const center = left + width / 2
  const nearest = minIndex(path, (point) => Math.abs(point.x - center))
  const { time, value } = points[nearest]
  return {
    ...label,
    time,
    value,
    dx: Math.round(left - path[nearest].x),
    dy: Math.round(y - path[nearest].y),
  }
}

export const overlaps = (a: Box, b: Box) =>
  a.x < b.x + b.width &&
  b.x < a.x + a.width &&
  a.y < b.y + b.height &&
  b.y < a.y + a.height

/** The first place from the top where a text down along a line is free */
export function getFreeTop(
  text: { x: number; width: number; height: number },
  covers: Box[],
  plot: Box,
): number {
  let y = plot.y
  for (const cover of covers.toSorted((a, b) => a.y - b.y))
    if (overlaps({ ...text, y }, cover)) y = cover.y + cover.height
  return y + text.height <= plot.y + plot.height ? y : plot.y
}
