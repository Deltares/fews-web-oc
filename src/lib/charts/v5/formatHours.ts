const HOUR = 3_600_000

/** A duration in whole hours, or minutes below one hour, rounded up: "3 hr" */
export function formatHours(
  duration: number,
  n: (value: number, options: Intl.NumberFormatOptions) => string,
): string {
  const unit = duration < HOUR ? 'minute' : 'hour'
  const count = Math.ceil(duration / (duration < HOUR ? HOUR / 60 : HOUR))
  return n(count, { style: 'unit', unit, unitDisplay: 'short' })
}
