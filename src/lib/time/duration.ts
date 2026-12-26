const MINUTE_MS = 60_000
const HOUR_MS = 60 * MINUTE_MS
const DAY_MS = 24 * HOUR_MS

/**
 * A length of time, rounded down: "22 min", "1 h 55 min", "16 h" or "3 d".
 * The minutes matter for a short time only.
 */
export function formatDuration(milliseconds: number): string {
  if (milliseconds < HOUR_MS) {
    return `${Math.floor(milliseconds / MINUTE_MS)} min`
  }
  if (milliseconds < 6 * HOUR_MS) {
    const minutes = Math.floor((milliseconds % HOUR_MS) / MINUTE_MS)
    const hours = `${Math.floor(milliseconds / HOUR_MS)} h`
    return minutes ? `${hours} ${minutes} min` : hours
  }
  if (milliseconds < 2 * DAY_MS) {
    return `${Math.floor(milliseconds / HOUR_MS)} h`
  }
  return `${Math.floor(milliseconds / DAY_MS)} d`
}
