import { bisector } from 'd3'
import { isValue } from '@/lib/charts/dataFromResources'
import type { SeriesData } from '@/lib/timeseries/types/SeriesData'

/** An interval this much longer than the usual step has values missing in it */
const LONG_STEP = 1.5
/** The steps on each side that say what the usual step is */
const NEIGHBOURS = 4

const getPosition = (event: SeriesData) => Number(event.x)
const { left } = bisector<SeriesData, number>(getPosition)

/** The step that most steps are close to; undefined without one */
function getUsualStep(steps: number[]): number | undefined {
  // The lower one of the two in the middle, as in the plot
  const middle = steps.toSorted((a, b) => a - b)[(steps.length - 1) >> 1]
  if (middle === undefined) return undefined
  const close = steps.filter((step) => Math.abs(step - middle) <= middle / 4)
  return close.length * 2 > steps.length ? middle : undefined
}

function getSteps(data: SeriesData[], from: number, to: number): number[] {
  const rows = data.slice(Math.max(0, from), Math.max(0, to + 1))
  return rows
    .slice(1)
    .map((event, index) => getPosition(event) - getPosition(rows[index]))
    .filter((step) => step > 0)
}

/** The usual step around the interval that ends at `row` */
function getStepAround(data: SeriesData[], row: number): number | undefined {
  const sides = [
    getSteps(data, row - 1 - NEIGHBOURS, row - 1),
    getSteps(data, row, row + NEIGHBOURS),
  ]
  const usual = sides.flatMap(
    // One step says nothing about how regular a side is
    (steps) => (steps.length > 1 ? (getUsualStep(steps) ?? []) : []),
  )
  return usual.length > 0 ? Math.max(...usual) : getUsualStep(sides.flat())
}

/**
 * The event that is current at a position: the nearest one, when that has a
 * value. The same rule as that of the plot for the tooltip and for the selected
 * time, which it does not have for another position. Undefined where values are
 * missing. The data has to be in order, with a value on both sides.
 */
export function findCurrentEvent(
  data: SeriesData[],
  position: number,
): (SeriesData & { y: number }) | undefined {
  const row = left(data, position)
  if (row >= data.length) return undefined
  const after = data[row]
  if (getPosition(after) === position) return isValue(after) ? after : undefined
  if (row === 0) return undefined

  const before = data[row - 1]
  const toBefore = position - getPosition(before)
  const toAfter = getPosition(after) - position
  const [nearest, distance] =
    toAfter < toBefore ? [after, toAfter] : [before, toBefore]
  if (!isValue(nearest)) return undefined
  const interval = toBefore + toAfter
  const step = getStepAround(data, row) ?? interval
  return interval > step * LONG_STEP && distance > step / 2
    ? undefined
    : nearest
}

const sorted = { x: new WeakMap(), y: new WeakMap() } as Record<
  'x' | 'y',
  WeakMap<SeriesData[], SeriesData[]>
>

/**
 * The data of a plot without time, in order along the axis that is read: `x` is
 * then the position and `y` the value, also in a vertical profile
 */
export function getDataAlong(data: SeriesData[], axis: 'x' | 'y') {
  let result = sorted[axis].get(data)
  if (!result) {
    result = data
      .filter((event) => event.x !== null && event.y !== null)
      .map((event) =>
        axis === 'x'
          ? event
          : { ...event, x: event.y as number, y: Number(event.x) },
      )
      .toSorted((a, b) => getPosition(a) - getPosition(b))
    sorted[axis].set(data, result)
  }
  return result
}
