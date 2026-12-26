import { findNearestDateIndex } from '@/lib/utils/dates'

/** The steps of an observation that play by themselves */
export const RECENT_STEPS = 24

export interface LoopRange {
  start: number
  end: number
}

/**
 * The part of the dates that plays by itself: from now on for a forecast,
 * otherwise the last steps up to the newest.
 */
export function getLoopRange(dates: Date[], now: Date): LoopRange | undefined {
  if (dates.length < 2) return undefined
  const end = dates.length - 1
  const nearest = findNearestDateIndex(dates, now)
  // One step after now is not a loop, that is an observation with a fast clock
  if (dates[end] > now && end - nearest >= 2) return { start: nearest, end }
  return { start: Math.max(0, end - (RECENT_STEPS - 1)), end }
}

/**
 * Where a time is on a slider that draws its dates with equal spacing, as an
 * index with a fraction. Undefined outside the dates.
 */
export function getStepPosition(dates: Date[], time: Date): number | undefined {
  const value = time.getTime()
  if (dates.length === 0) return undefined
  const after = dates.findIndex((date) => date.getTime() >= value)
  if (after < 0) return undefined
  if (dates[after].getTime() === value) return after
  if (after === 0) return undefined
  const before = dates[after - 1].getTime()
  return after - 1 + (value - before) / (dates[after].getTime() - before)
}

/**
 * The position of the start of a run. A forecast often has its first value one
 * step after its start: that start is drawn at the first step.
 */
export function getRunStartPosition(
  dates: Date[],
  runStart: Date,
): number | undefined {
  if (dates.length > 1 && runStart < dates[0]) {
    const step = dates[1].getTime() - dates[0].getTime()
    return dates[0].getTime() - runStart.getTime() <= step ? 0 : undefined
  }
  return getStepPosition(dates, runStart)
}

export interface RailLabel {
  id: string
  /** The places it may go at, best first: the left side of the label in px */
  lefts: number[]
  width: number
}

/**
 * Places the labels above the rail, the first ones first. A label that fits at
 * none of its places is left out.
 */
export function placeRailLabels(
  labels: RailLabel[],
  railWidth: number,
): Record<string, number> {
  const taken: [number, number][] = []
  const placed: Record<string, number> = {}
  for (const { id, lefts, width } of labels) {
    const left = lefts.find(
      (left) =>
        left >= 0 &&
        left + width <= railWidth &&
        taken.every(([from, to]) => left + width <= from || left >= to),
    )
    if (left === undefined) continue
    placed[id] = left
    taken.push([left, left + width])
  }
  return placed
}
