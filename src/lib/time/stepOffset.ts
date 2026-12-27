import { formatDuration } from './duration'

const MINUTE_MS = 60_000
const HOUR_MS = 60 * MINUTE_MS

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
 * Undefined for a minute or less, or less than a tenth of the step.
 */
export function formatStepOffset(
  offset: number,
  step: number,
): string | undefined {
  const size = Math.abs(offset)
  if (size <= MINUTE_MS || size < step / 10) return undefined
  return `(${offset < 0 ? '-' : '+'}${formatDuration(size)})`
}

/**
 * Texts as wide as the differences that the nearest step can have, at most
 * half a step: in minutes, in hours with minutes and the largest one.
 */
export function getStepOffsetWidths(step: number): string[] {
  const largest = step / 2
  if (largest <= MINUTE_MS) return []
  return [59 * MINUTE_MS, 6 * HOUR_MS - MINUTE_MS, largest].map(
    (size) => `(+${formatDuration(Math.min(size, largest))})`,
  )
}
