/**
 * Whether one of the times is in the period. A period without finite bounds, as
 * for a chart that only follows its data, contains every time.
 */
export function hasTimeInPeriod(
  times: number[],
  [start, end]: [number, number],
): boolean {
  const unbounded = !Number.isFinite(start) || !Number.isFinite(end)
  return times.some((time) => unbounded || (time >= start && time <= end))
}
