import { hasCellValue } from './cellMark'
import type { TableData } from './tableData'

// Where the table opens and where the lines of T0 and Now are. All functions
// take the times of the rows in date order, earliest first, whatever the sort
// order of the table is.

/** The number of rows before `time`: the index of the first row at or after it */
export function findRowIndexFrom(times: readonly number[], time: number) {
  let low = 0
  let high = times.length
  while (low < high) {
    const middle = (low + high) >>> 1
    if (times[middle] < time) low = middle + 1
    else high = middle
  }
  return low
}

/** Whether `time` is within the rows, the first and last row included */
export function isTimeInRows(times: readonly number[], time: number) {
  return times.length > 0 && time >= times[0] && time <= times.at(-1)!
}

/**
 * The row nearest to `time`; of two rows equally near the earlier one. A time
 * outside the rows gives the first or last row. -1 without rows.
 */
export function findNearestRowIndex(times: readonly number[], time: number) {
  if (times.length === 0) return -1
  const next = findRowIndexFrom(times, time)
  if (next === 0) return 0
  if (next === times.length) return times.length - 1
  return time - times[next - 1] <= times[next] - time ? next - 1 : next
}

/** The last row in which a series has a value. -1 when no row has one. */
export function findLastValueRowIndex(
  rows: readonly TableData[],
  seriesIds: readonly string[],
) {
  for (let index = rows.length - 1; index >= 0; index--) {
    const row = rows[index]
    for (const id of seriesIds) {
      const datum = row[id]
      if (datum && !(datum instanceof Date) && hasCellValue(datum)) return index
    }
  }
  return -1
}

export type OpeningReason = 'selected' | 'now' | 'lastValue' | 'first'

export interface OpeningRow {
  index: number
  reason: OpeningReason
}

export interface OpeningRowInput {
  times: readonly number[]
  selectedTime?: number
  now?: number
  /** See {@link findLastValueRowIndex} */
  lastValueRowIndex: number
  /** The latest row is the first one shown */
  descending: boolean
}

/**
 * The row at which the table opens: the selected time, else Now, else the
 * last value, else the first row that is shown.
 *
 * A selected time outside the rows gives the nearest row. Now only counts
 * when it is within the rows: a table of last year does not open at its end
 * because that is nearest to today.
 */
export function getOpeningRow(input: OpeningRowInput): OpeningRow | undefined {
  const { times, selectedTime, now } = input
  if (times.length === 0) return undefined
  if (selectedTime !== undefined && Number.isFinite(selectedTime)) {
    return {
      index: findNearestRowIndex(times, selectedTime),
      reason: 'selected',
    }
  }
  if (now !== undefined && isTimeInRows(times, now)) {
    return { index: findNearestRowIndex(times, now), reason: 'now' }
  }
  if (input.lastValueRowIndex >= 0) {
    return { index: input.lastValueRowIndex, reason: 'lastValue' }
  }
  return { index: input.descending ? times.length - 1 : 0, reason: 'first' }
}

export interface TimeLinePosition {
  /** The first row at or after the time; the line is at its earlier edge */
  rowIndex: number
  /** The edge of that row as it is shown */
  edge: 'top' | 'bottom'
}

/**
 * Where the line of a time is between the rows: before the first row at or
 * after that time. With the latest row on top that is below this row.
 * Undefined for a time outside the rows.
 */
export function getTimeLinePosition(
  times: readonly number[],
  time: number | undefined,
  descending: boolean,
): TimeLinePosition | undefined {
  if (time === undefined || !isTimeInRows(times, time)) return undefined
  return {
    rowIndex: findRowIndexFrom(times, time),
    edge: descending ? 'bottom' : 'top',
  }
}

/** The one T0 of the runs; undefined without runs or with more than one T0 */
export function getSingleT0(
  runs: readonly { t0: Date }[] | undefined,
): Date | undefined {
  const times = new Set((runs ?? []).map((run) => run.t0.getTime()))
  if (times.size !== 1) return undefined
  const [time] = times
  return Number.isFinite(time) ? new Date(time) : undefined
}
