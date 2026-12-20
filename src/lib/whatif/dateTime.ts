/**
 * Pure helpers for What-if date/time properties: align a date/time to a
 * cardinal time step, keep it within a relative view period and step it
 * forwards or backwards. Used by the JSON Forms date-time control.
 */

const MILLISECONDS_PER_HOUR = 60 * 60 * 1000

export type TimeStepRoundMode = 'round' | 'floor' | 'ceil'

export interface DateTimeConstraints {
  /** Length of the cardinal time step in hours, or null for none */
  timeStepHours: number | null
  /** The valid range [start, end], or null for no range */
  range: [Date, Date] | null
}

const roundFunctions: Record<TimeStepRoundMode, (x: number) => number> = {
  round: Math.round,
  floor: Math.floor,
  ceil: Math.ceil,
}

/**
 * Aligns a date/time to a multiple of the time step since the epoch (GMT).
 * Returns the same Date object when it is already aligned.
 */
export function alignToTimeStep(
  date: Date,
  timeStepHours: number,
  mode: TimeStepRoundMode = 'round',
): Date {
  const timeStepMilliseconds = timeStepHours * MILLISECONDS_PER_HOUR
  const rounded = new Date(
    roundFunctions[mode](date.getTime() / timeStepMilliseconds) *
      timeStepMilliseconds,
  )
  return rounded.getTime() === date.getTime() ? date : rounded
}

/**
 * Keeps a date/time within a range. A date outside the range moves to the
 * first (or last) time step within it when a time step is given, otherwise
 * to the start (or end) of the range.
 */
export function limitToRange(
  date: Date,
  range: [Date, Date],
  timeStepHours: number | null,
): Date {
  const [start, end] = range
  if (date < start) {
    return timeStepHours === null
      ? start
      : alignToTimeStep(start, timeStepHours, 'ceil')
  }
  if (date > end) {
    return timeStepHours === null
      ? end
      : alignToTimeStep(end, timeStepHours, 'floor')
  }
  return date
}

/** Aligns a date/time to the time step, then limits it to the range */
export function constrainDateTime(
  date: Date,
  { timeStepHours, range }: DateTimeConstraints,
): Date {
  const aligned =
    timeStepHours === null ? date : alignToTimeStep(date, timeStepHours)
  return range ? limitToRange(aligned, range, timeStepHours) : aligned
}

/**
 * The previous or next valid time step. A date/time outside the range moves
 * into it; one that is not aligned moves to the nearest time step in the
 * direction of stepping.
 */
export function stepDateTime(
  date: Date,
  isNext: boolean,
  constraints: DateTimeConstraints,
): Date {
  const { timeStepHours, range } = constraints
  if (timeStepHours === null || timeStepHours <= 0) return date
  if (range) {
    const [start, end] = range
    if (date < start || date > end) return constrainDateTime(date, constraints)
  }
  const aligned = alignToTimeStep(
    date,
    timeStepHours,
    isNext ? 'ceil' : 'floor',
  )
  if (aligned.getTime() !== date.getTime()) {
    return constrainDateTime(aligned, constraints)
  }
  const offsetHours = isNext ? timeStepHours : -timeStepHours
  const next = new Date(date.getTime() + offsetHours * MILLISECONDS_PER_HOUR)
  return constrainDateTime(next, constraints)
}

/** Whether stepping in a direction changes the date/time */
export function canStepDateTime(
  date: Date,
  isNext: boolean,
  constraints: DateTimeConstraints,
): boolean {
  if (constraints.range) {
    const [start, end] = constraints.range
    if (date < start) return isNext
    if (date > end) return !isNext
  }
  return stepDateTime(date, isNext, constraints).getTime() !== date.getTime()
}
