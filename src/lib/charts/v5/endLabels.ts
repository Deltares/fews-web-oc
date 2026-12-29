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

export interface LineEnd {
  id: string
  text: string
  yScale: string
  /** The values of the line in view, the last one is its end */
  points: LinePoint[]
  color: string | undefined
}

export interface LinePoint {
  time: number
  value: number
}

export const END_LABEL_SIZE = 12
/** The height of a row of labels, so that they do not touch */
const ROW = 14
const GAP = 4

const isValue = (event: SeriesData) =>
  event.x !== null &&
  event.y !== null &&
  Number.isFinite(event.y) &&
  isReliableData(event)

/** The values that are in view */
function getPoints(
  data: SeriesData[],
  [start, end]: [number, number],
): LinePoint[] {
  const times = data.map(({ x }) => Number(x))
  return data
    .slice(bisectLeft(times, start), bisectRight(times, end))
    .filter(isValue)
    .map(({ x, y }) => ({ time: Number(x), value: y! }))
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

/** The end in view of each line of a run, once for a hindcast and its forecast */
export function getLineEnds(
  config: ChartConfig,
  resources: Record<string, Series>,
  view: [number, number],
  isHidden: (item: ChartSeries, index: number) => boolean,
): LineEnd[] {
  const yScales = getYScales(config.yAxis)
  const ends = new Map<string, LineEnd>()
  for (const [index, item] of config.series.entries()) {
    if (item.type !== 'line' || !item.runLine) continue
    if (item.visibleInPlot === false || isHidden(item, index)) continue
    const points = findPoints(item, resources, view)
    if (!points) continue
    const { text, line } = item.runLine
    const known = ends.get(line)
    if (known && known.points.at(-1)!.time >= points.at(-1)!.time) continue
    ends.set(line, {
      points,
      id: `end-label:${line}`,
      text,
      yScale: getYScaleId(item, yScales),
      color:
        typeof item.style.stroke === 'string' ? item.style.stroke : undefined,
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
}

interface Point {
  x: number
  y: number
}

export interface Box extends Point {
  width: number
  height: number
}

interface Line {
  end: LineEnd
  /** In pixels, from left to right */
  path: Point[]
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
  { project, measure, plot, obstacles = [] }: EndLabelOptions,
): EndLabel[] {
  const lines = ends.map((end): Line => ({
    end,
    path: end.points.map((point) => project(point, end.yScale)),
    width: measure(end.text),
  }))
  const taken = [...obstacles]
  return lines.flatMap((line) => {
    const others = lines.filter((other) => other !== line)
    const [best] = [...getEndPlaces(line, plot), ...getLinePlaces(line, plot)]
      .filter((place) => {
        const box = getBox(line, place)
        return (
          isInside(box, plot) &&
          isNearest(line, place, others) &&
          !taken.some((other) => overlaps(box, other))
        )
      })
      .map((place) => ({
        ...place,
        cost: place.cost + getCrossedCost(line, place, lines),
      }))
      .toSorted((a, b) => a.cost - b.cost)
    if (!best) return []
    taken.push(getBox(line, best))
    return [toLabel(line, best)]
  })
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
    const y = getHeight(path, x)!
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

/** The height of a line at a place; undefined where it is not */
function getHeight(path: Point[], x: number): number | undefined {
  const index = bisectPoints(path, x)
  const [before, after] = [path[index - 1], path[index]]
  if (!after) return undefined
  if (after.x === x || !before) return after.x === x ? after.y : undefined
  const part = (x - before.x) / (after.x - before.x)
  return before.y + part * (after.y - before.y)
}

const getBox = ({ width }: Line, { left, y }: Place): Box => ({
  x: left,
  y: y - ROW / 2,
  width,
  height: ROW,
})

const isInside = (box: Box, plot: Box) =>
  box.x >= plot.x &&
  box.x + box.width <= plot.x + plot.width &&
  box.y >= plot.y &&
  box.y + box.height <= plot.y + plot.height

/** Between a text and a line in pixels, zero when that goes through the text */
function getGap(path: Point[], { left, y }: Place, width: number): number {
  const right = left + width
  const from = Math.max(left - ROW, path[0].x)
  const to = Math.min(right + ROW, path.at(-1)!.x)
  let gap = Infinity
  let before = getHeight(path, from)
  for (let x = from; x <= to && before !== undefined; x += 2) {
    const height = getHeight(path, x) ?? before
    const top = Math.min(before, height)
    const bottom = Math.max(before, height)
    const across = Math.max(left - x, x - right, 0)
    const along = Math.max(top - y - HALF_TEXT, y - HALF_TEXT - bottom, 0)
    gap = Math.min(gap, Math.hypot(across, along))
    before = height
  }
  return gap
}

/**
 * Whether a number can only be read as that of its own line. Lines at one place
 * can share it, as they can not be told apart there.
 */
function isNearest(
  { path, width }: Line,
  place: Place,
  others: Line[],
): boolean {
  const own = getGap(path, place, width)
  if (own > MAX_GAP) return false
  const center = Math.min(place.left + width / 2, path.at(-1)!.x)
  return others.every((other) => {
    const height = getHeight(other.path, center) ?? Infinity
    if (Math.abs(height - getHeight(path, center)!) <= 1) return true
    const gap = getGap(other.path, place, width)
    return gap > 0 && gap >= own - 1
  })
}

/** Of the others only those at the place of its own line can go through it */
const getCrossedCost = ({ width }: Line, place: Place, lines: Line[]) =>
  lines.some(({ path }) => getGap(path, place, width) === 0) ? COSTS.crossed : 0

/** From the value that is nearest, so it goes with its line in a zoom */
function toLabel({ end, path, width }: Line, { left, y }: Place): EndLabel {
  const { points, ...label } = end
  const center = left + width / 2
  const nearest = minIndex(path, (point) => Math.abs(point.x - center))
  return {
    ...label,
    ...points[nearest],
    dx: Math.round(left - path[nearest].x),
    dy: Math.round(y - path[nearest].y),
  }
}

const overlaps = (a: Box, b: Box) =>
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
