const MINUTE_MS = 60_000
const HOUR_MS = 60 * MINUTE_MS
const DAY_MS = 24 * HOUR_MS

/** A length of time in one unit, rounded down: "22 min", "16 h" or "3 d" */
export function formatDuration(milliseconds: number): string {
  if (milliseconds < HOUR_MS) {
    return `${Math.floor(milliseconds / MINUTE_MS)} min`
  }
  if (milliseconds < 2 * DAY_MS) {
    return `${Math.floor(milliseconds / HOUR_MS)} h`
  }
  return `${Math.floor(milliseconds / DAY_MS)} d`
}
