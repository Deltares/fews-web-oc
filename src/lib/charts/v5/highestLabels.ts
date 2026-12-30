import { isInside, overlaps, ROW, type Box } from './endLabels'

interface Point {
  x: number
  y: number
}

/** From one value to the next, in pixels */
export type Segment = [Point, Point]

/** A highest value in the plot, with the width of its text */
export interface HighestPoint extends Point {
  id: string
  width: number
  /** The line that it is on, in pixels */
  line: Segment[]
}

/** Where a text goes: its middle, from the value */
export interface HighestPlace {
  id: string
  dx: number
  dy: number
}

export interface HighestPlaceOptions {
  /** The plot, with the room that its margins already have for a text */
  area: Box
  /** Texts, bars and what lies on the plot */
  obstacles: Box[]
  /** The lines of levels, of T0 and of now */
  rules: Box[]
  /** The other lines in the plot */
  lines: Segment[]
  /** Where the texts are now: they stay as long as that is free */
  previous?: HighestPlace[]
}

/** Of the dot at the value */
export const DOT_RADIUS = 3.5
/** Between a text and its dot */
const GAP = 2.5
/** From the middle of a text to its value: above or below the dot */
const RISE = DOT_RADIUS + GAP + ROW / 2
/** The room for a text above a value, also of one at the top of its axis */
export const ROOM_ABOVE = Math.ceil(RISE + ROW / 2)
/**
 * Between a text and another line. Less than to its own value, so that a text is
 * never closer to a line that it is not of.
 */
const CLEARANCE = DOT_RADIUS + GAP - 1
/** Between a text and its own line, which only passes beside it */
const OWN_CLEARANCE = 2
/** Between a text and what else is in the plot */
const MARGIN = 2
/** Further up, over something that is right above the value */
const LIFTS = [0, 4, 8]
/** Beside a line that falls away from its highest value, further off and lower */
const BESIDE = [0, 4, 8].flatMap((off) => [0, 4, 8].map((down) => [off, down]))
/** Along the text, as parts of its width: the value stays within the text */
const SHIFTS = [0, 0.125, 0.25, 0.375, 0.5].flatMap((part) => [part, -part])

const grow = ({ x, y, width, height }: Box, by: number): Box => ({
  x: x - by,
  y: y - by,
  width: width + 2 * by,
  height: height + 2 * by,
})

const getBox = (
  { x, y, width }: HighestPoint,
  dx: number,
  dy: number,
): Box => ({
  x: x + dx - width / 2,
  y: y + dy - ROW / 2,
  width,
  height: ROW,
})

/** The text and its value, as one box */
function getReach(box: Box, { x, y }: Point): Box {
  const left = Math.min(box.x, x)
  const top = Math.min(box.y, y)
  return {
    x: left,
    y: top,
    width: Math.max(box.x + box.width, x) - left,
    height: Math.max(box.y + box.height, y) - top,
  }
}

/**
 * The parts of a line, in pixels: undefined for a missing value. Of more values
 * in one pixel only the first, the lowest, the highest and the last one count.
 */
export function toSegments(points: Iterable<Point | undefined>): Segment[] {
  const segments: Segment[] = []
  let previous: Point | undefined
  let column: Point[] = []
  const add = (point: Point) => {
    if (previous) segments.push([previous, point])
    previous = point
  }
  const close = () => {
    if (column.length === 0) return
    const [first, lowest, highest, last] = column
    add(first)
    if (lowest !== first) add(lowest)
    if (highest !== first && highest !== lowest) add(highest)
    if (last !== previous) add(last)
    column = []
  }
  for (const point of points) {
    if (!point) {
      close()
      previous = undefined
    } else if (Math.floor(column[0]?.x) === Math.floor(point.x)) {
      if (point.y > column[1].y) column[1] = point
      if (point.y < column[2].y) column[2] = point
      column[3] = point
    } else {
      close()
      column = [point, point, point, point]
    }
  }
  close()
  return segments
}

/** Whether a part of a line is in a box */
export function crosses([from, to]: Segment, box: Box): boolean {
  // Most are far away
  if (from.x < box.x && to.x < box.x) return false
  if (from.y < box.y && to.y < box.y) return false
  const [right, bottom] = [box.x + box.width, box.y + box.height]
  if (from.x > right && to.x > right) return false
  if (from.y > bottom && to.y > bottom) return false

  let [start, end] = [0, 1]
  const sides = [
    [to.x - from.x, box.x - from.x, box.x + box.width - from.x],
    [to.y - from.y, box.y - from.y, box.y + box.height - from.y],
  ]
  for (const [length, low, high] of sides) {
    if (length === 0) {
      if (low > 0 || high < 0) return false
      continue
    }
    const [enter, leave] = [low / length, high / length].sort((a, b) => a - b)
    start = Math.max(start, enter)
    end = Math.min(end, leave)
  }
  return start <= end
}

const isCrossed = (box: Box, lines: Segment[]) =>
  lines.some((line) => crosses(line, box))

/** The places for a text, the best one first: above, below and beside its dot */
function getOffsets({ x, width }: HighestPoint, area: Box): [number, number][] {
  const half = width / 2
  const [first, last] = [area.x + half, area.x + area.width - half]
  /** At the edge of the plot the text moves along, as far as its value */
  const keepInside = (dx: number) => Math.min(Math.max(x + dx, first), last) - x
  const shifts = [...new Set(SHIFTS.map((part) => keepInside(part * width)))]
    .filter((dx) => Math.abs(dx) <= half + DOT_RADIUS)
    .toSorted((a, b) => Math.abs(a) - Math.abs(b))
  const beside = DOT_RADIUS + GAP + half
  return [
    ...LIFTS.flatMap((lift) =>
      shifts.map((dx): [number, number] => [dx, -RISE - lift]),
    ),
    ...shifts.map((dx): [number, number] => [dx, RISE]),
    ...BESIDE.flatMap(([off, down]): [number, number][] => [
      [beside + off, down],
      [-beside - off, down],
    ]),
  ]
}

/**
 * A place for the text of each highest value, right beside it and clear of
 * everything else in the plot. One without such a place is left out.
 */
export function placeHighest(
  points: HighestPoint[],
  { area, obstacles, rules, lines, previous = [] }: HighestPlaceOptions,
): HighestPlace[] {
  const dots = points.map(({ x, y }) =>
    grow({ x, y, width: 0, height: 0 }, DOT_RADIUS),
  )
  const isFreeDot = (dot: Box) =>
    !obstacles.some((obstacle) => overlaps(dot, obstacle))
  const taken = [...obstacles, ...rules].map((box) => grow(box, MARGIN))

  return points.flatMap((point, index) => {
    if (!isFreeDot(dots[index])) return []
    const otherDots = dots
      .filter((_, other) => other !== index)
      .map((dot) => grow(dot, CLEARANCE))
    const otherLines = points
      .filter((other) => other !== point)
      .flatMap(({ line }) => line)
      .concat(lines)
    const isFree = ([dx, dy]: [number, number]) => {
      const box = getBox(point, dx, dy)
      if (!isInside(box, area)) return false
      if ([...taken, ...otherDots].some((other) => overlaps(box, other)))
        return false
      // At the other side of a level a value would seem to be above it
      const reach = getReach(box, point)
      if (rules.some((rule) => overlaps(reach, rule))) return false
      return (
        !isCrossed(grow(box, CLEARANCE), otherLines) &&
        !isCrossed(grow(box, OWN_CLEARANCE), point.line)
      )
    }
    const known = previous.find(({ id }) => id === point.id)
    const places = getOffsets(point, area)
    if (known) places.unshift([known.dx, known.dy])
    const place = places.find(isFree)
    if (!place) return []
    taken.push(grow(getBox(point, ...place), MARGIN))
    return [{ id: point.id, dx: place[0], dy: place[1] }]
  })
}
