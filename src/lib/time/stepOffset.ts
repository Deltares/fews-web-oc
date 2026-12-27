import { formatDuration } from './duration'

const MINUTE_MS = 60_000
const HOUR_MS = 60 * MINUTE_MS
/** Up to this a difference is usual, such as the delay of a radar picture */
const QUIET_MS = 5 * MINUTE_MS

export interface StepOffset {
  /** "(+28 min)"; undefined when the difference says too little */
  text: string | undefined
  /** What the difference is, with now */
  hint: string
  /** Texts of the widths that it can have, to keep its room */
  widths: string[]
}

/**
 * How far a step is from now: "(+28 min)" later, "(-32 min)" earlier.
 * Undefined unless it is more than 5 minutes and more than a tenth of the step.
 */
export function formatStepOffset(
  offset: number,
  step: number,
): string | undefined {
  const size = Math.abs(offset)
  if (size <= QUIET_MS || size <= step / 10) return undefined
  return `(${offset < 0 ? '-' : '+'}${formatDuration(size)})`
}

/**
 * Texts as wide as the differences that can be told, to keep their room. Within
 * the dates the nearest step differs at most half a step: in minutes, in hours
 * with minutes and the largest one. Outside them, such as with data that runs
 * behind, there is no limit, so room for minutes is kept.
 */
export function getStepOffsetWidths(
  step: number,
  isOutsideDates = false,
): string[] {
  const largest = step / 2
  const within =
    largest > QUIET_MS
      ? [59 * MINUTE_MS, 6 * HOUR_MS - MINUTE_MS, largest].map((size) =>
          Math.min(size, largest),
        )
      : []
  const sizes = isOutsideDates ? [...within, 59 * MINUTE_MS] : within
  return sizes.map((size) => `(+${formatDuration(size)})`)
}
