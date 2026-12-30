import { toDisplayDateTime } from './timeZone'

/**
 * Gives the day of a time in the display time zone, as yyyy-MM-dd. It is fast
 * for many times in order: those of one day follow each other.
 */
export function createDayOf() {
  let start = 0
  let end = 0
  let date: string | undefined
  return (time: number | null) => {
    if (time === null) return undefined
    if (time < start || time >= end) {
      const day = toDisplayDateTime(time).startOf('day')
      start = day.toMillis()
      end = day.plus({ days: 1 }).toMillis()
      date = day.toISODate() ?? undefined
    }
    return date
  }
}
