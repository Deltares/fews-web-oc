import { bisectRight } from 'd3'
import type { ChartConfig } from '@/lib/charts/types/ChartConfig'
import type { ChartSeries } from '@/lib/charts/types/ChartSeries'
import { isReliableData } from '@/lib/charts/dataFromResources'
import type { Series } from '@/lib/timeseries/timeSeries'
import type { SeriesData } from '@/lib/timeseries/types/SeriesData'
import { getResources } from './chartMarks'
import { getYScaleId, getYScales } from './yScales'

/** Where the number of a run is, as an option of the text mark of the library */
export interface EndLabel {
  id: string
  text: string
  yScale: string
  time: number
  value: number
  /** From that point, in pixels */
  dx: number
  dy: number
  anchor: 'start' | 'end'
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
  time: number
  value: number
  color: string | undefined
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

/** The last value that is in view */
function findLast(
  data: SeriesData[],
  [start, end]: [number, number],
): SeriesData | undefined {
  let index = bisectRight(
    data.map(({ x }) => Number(x)),
    end,
  )
  while (--index >= 0 && Number(data[index].x) >= start)
    if (isValue(data[index])) return data[index]
  return undefined
}

/** Of an ensemble the member in the middle */
function findEnd(
  item: ChartSeries,
  resources: Record<string, Series>,
  view: [number, number],
) {
  const ends = getResources(item.dataResources[0], resources)
    .flatMap(({ data }) => findLast(data ?? [], view) ?? [])
    .map(({ x, y }) => ({ time: Number(x), value: y! }))
  const time = Math.max(...ends.map((end) => end.time))
  const last = ends
    .filter((end) => end.time === time)
    .toSorted((a, b) => a.value - b.value)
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
    const end = findEnd(item, resources, view)
    if (!end) continue
    const { text, line } = item.runLine
    const known = ends.get(line)
    if (known && known.time >= end.time) continue
    ends.set(line, {
      ...end,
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
  /** The place of a line end in the plot, in pixels */
  project: (end: LineEnd) => { x: number; y: number }
  measure: (text: string) => number
  plot: Box
  /** What lies on the plot, as a legend or a button */
  covers?: Box[]
  /** Smaller things that a label can go around, as the names of levels */
  names?: Box[]
}

export interface Box {
  x: number
  y: number
  width: number
  height: number
}

interface Place {
  end: LineEnd
  point: { x: number; y: number }
  /** The left side */
  left: number
  /** The middle */
  y: number
  width: number
  anchor: EndLabel['anchor']
}

/**
 * The numbers beside the ends of the lines, or above them when a line goes on to
 * the edge of the plot. Those that would be over each other are below each
 * other, in the order of the lines.
 */
export function placeEndLabels(
  ends: LineEnd[],
  { project, measure, plot, covers = [], names = [] }: EndLabelOptions,
): EndLabel[] {
  const right = plot.x + plot.width
  const places = ends
    .map((end): Place => {
      const point = project(end)
      const width = measure(end.text)
      const hasRoom = point.x + GAP + width <= right
      return {
        end,
        point,
        width,
        anchor: hasRoom ? 'start' : 'end',
        left: hasRoom ? point.x + GAP : right - 2 - width,
        y: hasRoom ? point.y : point.y - ROW * 0.75,
      }
    })
    .filter(({ point }) => point.y >= plot.y && point.y <= plot.y + plot.height)
    .toSorted((a, b) => a.y - b.y)

  // Labels that are over each other horizontally share a column
  const columns: Place[][] = []
  for (const place of places) {
    const column = columns.find((others) =>
      others.some(
        (other) =>
          place.left < other.left + other.width + GAP &&
          other.left < place.left + place.width + GAP,
      ),
    )
    if (column) column.push(place)
    else columns.push([place])
  }
  for (const column of columns) {
    const room = getRoom(column, plot, covers)
    spread(column, ...room)
    avoidNames(column, names, room)
  }

  return places.map(({ end, point, left, width, y, anchor }) => ({
    ...end,
    dx: Math.round((anchor === 'start' ? left : left + width) - point.x),
    dy: Math.round(y - point.y),
    anchor,
  }))
}

const overlaps = (a: Box, b: Box) =>
  a.x < b.x + b.width &&
  b.x < a.x + a.width &&
  a.y < b.y + b.height &&
  b.y < a.y + a.height

/** Moves the labels that are under a name to the nearest side of it with room */
function avoidNames(column: Place[], names: Box[], room: Room) {
  for (const [index, place] of column.entries()) {
    if (!findName(place, place.y, names)) continue
    const [best] = ([-1, 1] as const)
      .flatMap((direction) => {
        const moved = pushFrom(column, index, direction, names, room)
        return moved ? [moved] : []
      })
      .toSorted((a, b) => a.distance - b.distance)
    best?.heights.forEach((y, other) => (column[other].y = y))
  }
}

const findName = ({ left, width }: Place, y: number, names: Box[]) =>
  names.find((name) =>
    overlaps({ x: left, y: y - ROW / 2, width, height: ROW }, name),
  )

/** The heights after a label goes up or down, with the next ones before it */
function pushFrom(
  column: Place[],
  start: number,
  direction: -1 | 1,
  names: Box[],
  [top, bottom]: Room,
) {
  const heights = column.map(({ y }) => y)
  let distance = 0
  let limit = heights[start]
  for (let index = start; column[index]; index += direction) {
    const place = column[index]
    let y = direction * Math.max(direction * place.y, direction * limit)
    for (let name = findName(place, y, names); name;) {
      const edge = direction < 0 ? name.y : name.y + name.height
      y = edge + direction * (ROW / 2 + 0.01)
      name = findName(place, y, names)
    }
    if (y < top || y > bottom) return undefined
    distance += Math.abs(y - place.y)
    heights[index] = y
    limit = y + direction * ROW
  }
  return { heights, distance }
}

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

type Room = [top: number, bottom: number]

/** The highest and lowest place for a label in a column */
function getRoom(column: Place[], plot: Box, covers: Box[]): Room {
  const whole = [plot.y + ROW / 2, plot.y + plot.height - ROW / 2] as const
  let [top, bottom] = whole
  for (const cover of covers) {
    const isBeside = column.every(
      ({ left, width }) =>
        left > cover.x + cover.width || left + width < cover.x,
    )
    if (isBeside) continue
    if (cover.y + cover.height / 2 < plot.y + plot.height / 2)
      top = Math.max(top, cover.y + cover.height + ROW / 2)
    else bottom = Math.min(bottom, cover.y - ROW / 2)
  }
  return bottom - top < column.length * ROW ? [...whole] : [top, bottom]
}

/** Moves the labels of a column as little as needed, half up and half down */
function spread(column: Place[], top: number, bottom: number) {
  let clusters = column.map((place) => ({ places: [place], y: place.y }))
  const height = (cluster: { places: Place[] }) => cluster.places.length * ROW
  const clamp = (cluster: { places: Place[]; y: number }) => {
    const half = (height(cluster) - ROW) / 2
    cluster.y = Math.max(top + half, Math.min(bottom - half, cluster.y))
  }
  clusters.forEach(clamp)
  for (let index = 1; index < clusters.length;) {
    const [a, b] = [clusters[index - 1], clusters[index]]
    if (b.y - a.y >= (height(a) + height(b)) / 2) {
      index++
      continue
    }
    const places = [...a.places, ...b.places]
    const wanted = places.reduce((sum, place) => sum + place.y, 0)
    const merged = { places, y: wanted / places.length }
    clamp(merged)
    clusters = clusters.toSpliced(index - 1, 2, merged)
    index = Math.max(1, index - 1)
  }
  for (const { places, y } of clusters)
    for (const [index, place] of places.entries())
      place.y = y + (index - (places.length - 1) / 2) * ROW
}
