import {
  findIndexFrom,
  findNearestIndex,
  getStepAround,
} from '@/lib/utils/dates'
import { hasCellValue } from './cellMark'
import type { TableData } from './tableData'

// Where the table opens and where the lines of T0 and Now are. All functions
// take the times of the rows in date order, earliest first, whatever the sort
// order of the table is.

/** The number of rows before `time`: the index of the first row at or after it */
export function findRowIndexFrom(times: readonly number[], time: number) {
  return findIndexFrom(times, time, (rowTime) => rowTime)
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
  return findNearestIndex(times, time, (rowTime) => rowTime)
}

/**
 * The row that stands for `time`: the nearest row, when it is at most half the
 * step around `time` away. In a gap, or well outside the rows, no row has the
 * time: -1.
 */
export function findRowIndexAt(times: readonly number[], time: number) {
  const index = findNearestRowIndex(times, time)
  if (index < 0) return -1
  const step = getStepAround(times, time, (rowTime) => rowTime)
  return Math.abs(times[index] - time) <= step / 2 ? index : -1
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

export interface TimeLinePlacement {
  /** The row that draws the line, counted in date order */
  rowIndex: number
  /** The edge of that row the line is at */
  edge: 'top' | 'bottom'
  /** Where the label is: over the line, or beside it at an end of the table */
  labelSide: 'center' | 'below' | 'above'
}

/**
 * Which row draws the line of a time. The line is between two rows; the
 * lower one of them draws it at its top, so the label over the line is not
 * covered by the row that comes after it. Only at the last row that is shown
 * the line is at the bottom, with its label above it.
 */
export function getTimeLinePlacement(
  times: readonly number[],
  time: number | undefined,
  descending: boolean,
): TimeLinePlacement | undefined {
  const position = getTimeLinePosition(times, time, descending)
  if (!position) return undefined
  if (!descending) {
    return {
      rowIndex: position.rowIndex,
      edge: 'top',
      labelSide: position.rowIndex === 0 ? 'below' : 'center',
    }
  }
  // The latest row is on top: the row below the line is the one before it
  if (position.rowIndex === 0) {
    return { rowIndex: 0, edge: 'bottom', labelSide: 'above' }
  }
  return { rowIndex: position.rowIndex - 1, edge: 'top', labelSide: 'center' }
}

/**
 * Whether the series are those of another table, which opens at its own
 * data: a display or location with other series. More series for the same
 * table, such as the members of an ensemble that arrive later, or fewer, are
 * the same table as long as one series stays.
 */
export function isOtherTable(
  previousSeriesIds: readonly string[],
  seriesIds: readonly string[],
): boolean {
  if (previousSeriesIds.length === 0) return false
  const previous = new Set(previousSeriesIds)
  return !seriesIds.some((id) => previous.has(id))
}

export interface ScrollAnchorInput {
  /** The times of the rows before and after the change, earliest first */
  previousTimes: readonly number[]
  times: readonly number[]
  scrollTop: number
  rowHeight: number
  descending: boolean
}

/**
 * How far to scroll after the rows changed, so the row at the top of the
 * view stays where it is: rows that are added or removed above it would
 * otherwise move it. 0 when nothing above it changed.
 */
export function getScrollShift(input: ScrollAnchorInput): number {
  const { previousTimes, times, scrollTop, rowHeight, descending } = input
  if (previousTimes.length === 0 || times.length === 0 || rowHeight <= 0) {
    return 0
  }
  const toDisplayIndex = (index: number, count: number) =>
    descending ? count - 1 - index : index

  const displayIndex = Math.min(
    Math.max(Math.floor(scrollTop / rowHeight), 0),
    previousTimes.length - 1,
  )
  const anchorTime =
    previousTimes[toDisplayIndex(displayIndex, previousTimes.length)]
  const nextDisplayIndex = toDisplayIndex(
    findNearestRowIndex(times, anchorTime),
    times.length,
  )
  return (nextDisplayIndex - displayIndex) * rowHeight
}

/** Where a table stood when it was hidden, see {@link getShownScroll} */
export interface HiddenTablePosition {
  scrollTop: number
  scrollLeft: number
  /** The times of its rows then, in the order of the data */
  times: readonly number[]
  /** The height of a row then; the density can change while it is hidden */
  rowHeight?: number
}

/**
 * Where a table that was hidden stands when it is shown again. A browser
 * forgets the scroll position of an element that is not drawn; the table is
 * put back with the same row under the eyes of the user, also when rows
 * were added or removed above it meanwhile, or the rows got another height.
 */
export function getShownScroll(
  hidden: HiddenTablePosition,
  options: { times: readonly number[]; rowHeight: number; descending: boolean },
): { scrollTop: number; scrollLeft: number } {
  // Where it stood, in rows of the height they have now
  const scrollTop =
    hidden.rowHeight && hidden.rowHeight > 0 && options.rowHeight > 0
      ? (hidden.scrollTop / hidden.rowHeight) * options.rowHeight
      : hidden.scrollTop
  const shift = getScrollShift({
    previousTimes: hidden.times,
    times: options.times,
    scrollTop,
    rowHeight: options.rowHeight,
    descending: options.descending,
  })
  return {
    scrollTop: Math.max(0, scrollTop + shift),
    scrollLeft: hidden.scrollLeft,
  }
}
