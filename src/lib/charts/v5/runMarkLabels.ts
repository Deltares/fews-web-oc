import type { ChartRunMark } from '@/lib/charts/types/TimeSeriesChartProps'

/** A mark in the period, at `x` pixels in the chart */
export type PlacedRunMark = ChartRunMark & { x: number }

interface Room {
  from: number
  to: number
}

export interface RunMarkOptions {
  /** The width of a text, in pixels */
  measure: (text: string) => number
  /** The width of the whole chart: a label above the plot can be beside it */
  width: number
  plot: Room
  /** The texts in the row above the plot, as the label of Now and axis titles */
  taken?: Room[]
  now?: number
}

export interface RunMarkLabels {
  /** For the charts library, that places them in this order */
  marks: ChartRunMark[]
  /**
   * Along their lines, as there is no room beside those for all of them. The
   * marks have no labels then.
   */
  upright: { id: string; time: Date; text: string; side: 'left' | 'right' }[]
}

/** Between a line and its label, as in the charts library */
const GAP = 4
/** The room for a label along its line */
export const UPRIGHT_ROOM = 15

interface Group {
  marks: PlacedRunMark[]
  label: string
}

/** Each number is one more, or one less, than the one before it */
function isRange(indexes: number[]): boolean {
  const step = indexes[1] - indexes[0]
  return (
    indexes.length > 2 &&
    Math.abs(step) === 1 &&
    indexes.every((index, place) => index === indexes[0] + place * step)
  )
}

/** "T0 [2]", "T0 [3] [2]" or "T0 [6]–[1]", in the order of the lines */
function getGroupLabel(marks: PlacedRunMark[]): string {
  const indexes = marks.flatMap(({ index }) => index ?? [])
  if (indexes.length < marks.length || marks.length < 2)
    return marks.at(-1)!.label
  const numbers = indexes.map((index) => `[${index}]`)
  const text = isRange(indexes)
    ? `${numbers[0]}–${numbers.at(-1)}`
    : numbers.join(' ')
  // The word before the number is in the language of the user already
  return marks[0].label.replace(numbers[0], text)
}

const toGroups = (marks: PlacedRunMark[]): Group[] =>
  marks
    .toSorted((a, b) => a.x - b.x)
    .map((mark) => ({ marks: [mark], label: mark.label }))

const getFirst = (group: Group) => group.marks[0]
const getLast = (group: Group) => group.marks.at(-1)!

/**
 * With one group in place of the one at an index and the nearest beside it.
 * Undefined when that is further away than the distance.
 */
function mergeWithNearest(
  groups: Group[],
  index: number,
  distance = UPRIGHT_ROOM,
): Group[] | undefined {
  const getGap = (left: number) =>
    left < 0 || left + 1 >= groups.length
      ? Infinity
      : getFirst(groups[left + 1]).x - getLast(groups[left]).x
  const left = getGap(index - 1) <= getGap(index) ? index - 1 : index
  if (getGap(left) >= distance) return undefined
  const marks = [...groups[left].marks, ...groups[left + 1].marks]
  return groups.toSpliced(left, 2, { marks, label: getGroupLabel(marks) })
}

/**
 * The marks that get the labels when each group has room for its label: at the
 * right of its line, or else at the left, above the plot or else at its top. Or
 * the index of a group without room.
 */
function placeBeside(
  groups: Group[],
  { measure, width, plot, taken = [], now }: RunMarkOptions,
): PlacedRunMark[] | number {
  const lines = groups.flatMap(({ marks }) => marks.map(({ x }) => x))
  const used = [...taken]
  const carriers: PlacedRunMark[] = []
  const isClear = ({ from, to }: Room, isAbove: boolean) => {
    const isCrossed = (x: number) => x > from - GAP && x < to + GAP
    // Its own line is at that distance
    if (lines.some((x) => isCrossed(x))) return false
    if (now !== undefined && isCrossed(now)) return false
    return isAbove
      ? from >= 0 &&
          to <= width &&
          !used.some((other) => from < other.to && other.from < to)
      : from >= plot.from && to <= plot.to
  }
  for (let index = groups.length - 1; index >= 0; index--) {
    const { label } = groups[index]
    const [first, last] = [getFirst(groups[index]), getLast(groups[index])]
    const size = measure(label)
    const places = [
      { mark: last, from: last.x + GAP, to: last.x + GAP + size },
      { mark: first, from: first.x - GAP - size, to: first.x - GAP },
    ]
    const above = places.find((place) => isClear(place, true))
    const place = above ?? places.find((other) => isClear(other, false))
    if (!place) return index
    if (above) used.push({ from: above.from - GAP, to: above.to + GAP })
    carriers.unshift(place.mark)
  }
  return carriers
}

function placeUpright(
  marks: PlacedRunMark[],
  { plot, now }: RunMarkOptions,
): RunMarkLabels['upright'] {
  let groups = toGroups(marks)
  for (;;) {
    const upright: RunMarkLabels['upright'] = []
    let taken = plot.from
    const crowded = groups.findIndex((group, index) => {
      const [first, last] = [getFirst(group), getLast(group)]
      const next = groups[index + 1]?.marks[0].x ?? plot.to
      const isNowNext = now !== undefined && now >= last.x && now < next
      const isNowBefore = now !== undefined && now > taken && now < first.x
      const right = (isNowNext ? now : next) - last.x
      const left = first.x - (isNowBefore ? now : taken)
      const isCrowded = right < UPRIGHT_ROOM && left < UPRIGHT_ROOM
      if (isCrowded && groups.length > 1) return true
      const side = right >= UPRIGHT_ROOM ? 'right' : 'left'
      const { id, time } = side === 'right' ? last : first
      upright.push({ id, time, text: group.label, side })
      taken = last.x + (side === 'right' ? UPRIGHT_ROOM : 0)
      return false
    })
    if (crowded < 0) return upright
    const merged = mergeWithNearest(groups, crowded, Infinity)
    if (!merged) return upright
    groups = merged
  }
}

/**
 * The marks with their labels, so that no run is without one. Runs of which the
 * labels would be over each other share one; without room for that either, the
 * labels are along the lines.
 */
export function placeRunMarkLabels(
  marks: PlacedRunMark[],
  options: RunMarkOptions,
): RunMarkLabels {
  const toMarks = (groups: Group[], carriers: PlacedRunMark[]) =>
    groups.toReversed().flatMap(({ marks: own, label }) =>
      own.toReversed().map(({ x: _x, ...mark }) => ({
        ...mark,
        label: carriers.some(({ id }) => id === mark.id) ? label : '',
      })),
    )
  let groups = toGroups(marks)
  for (;;) {
    const placed = placeBeside(groups, options)
    if (typeof placed !== 'number')
      return { marks: toMarks(groups, placed), upright: [] }
    const merged = mergeWithNearest(groups, placed)
    // Lines with room for a label along each do not share one
    if (!merged) break
    groups = merged
  }
  return {
    marks: toMarks(groups, []),
    upright: placeUpright(marks, options),
  }
}
