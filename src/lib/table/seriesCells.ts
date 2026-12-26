import type { TimeStep } from '@deltares/fews-pi-requests'
import { hasCellValue } from './cellMark'
import type { TableData, TableSeriesData } from './tableData'

// What the cells of a series are, from its place in the loaded rows: where
// its values start and stop, where a value is missing between two values,
// and which values in a row have the same flag. Made once for each update of
// the rows; a cell only looks its row up. No component is needed for it.
//
// All indexes are those of the rows in date order, earliest first, whatever
// the sort order of the table is.

/** What a cell is in its series */
export const CellKind = {
  /**
   * Nothing to expect: before the first or after the last value of the
   * series, or a time the series has no value for by its time step
   */
  Blank: 0,
  Value: 1,
  /** Between two values, where a value was expected */
  Gap: 2,
} as const
export type CellKind = (typeof CellKind)[keyof typeof CellKind]

/** The marks a run of values can have; reliable values have none */
export type RunKind = 'doubtful' | 'unreliable' | 'persistent-unreliable'

/** Cells of one series that follow each other */
export interface CellStretch {
  /** The first and last row of it, both included */
  start: number
  end: number
}

/** Values with the same mark that follow each other */
export interface FlagRun extends CellStretch {
  kind: RunKind
  /** The number of values; rows the series has no time at do not count */
  count: number
}

/** The times without a value between two values */
export interface SeriesGap extends CellStretch {
  /** The first and last time without a value */
  from: number
  to: number
  /** The number of times without a value, also those that have no row */
  count: number
}

export interface SeriesCells {
  /** A {@link CellKind} for each row */
  kinds: Uint8Array
  /** The rows of the first and last value; -1 for a series without values */
  firstValue: number
  lastValue: number
  runs: FlagRun[]
  /** For each row the index of its run in `runs`, or -1 */
  runOfRow: Int32Array
  gaps: SeriesGap[]
  /** Every value has this mark, and there is more than one value */
  allFlagged?: RunKind
  /** A value has a mark that is drawn in the cell: a shape */
  hasShapes: boolean
  /** An event names a user */
  hasUsers: boolean
}

export interface TableCells {
  /** The row of a time */
  rowOfTime: ReadonlyMap<number, number>
  series: ReadonlyMap<string, SeriesCells>
}

const unitSeconds: Record<string, number> = {
  second: 1,
  minute: 60,
  hour: 3600,
  day: 86400,
  week: 604800,
}

/**
 * The length of the time step of a series in milliseconds, when each step
 * is as long as the others. Undefined for a series without fixed times, for
 * steps of months or years and for steps at times of the day: there is no
 * telling which times were due.
 */
export function getFixedStep(timeStep: TimeStep | undefined) {
  if (timeStep === undefined || !('unit' in timeStep)) return undefined
  const seconds = unitSeconds[timeStep.unit.toLowerCase()]
  if (seconds === undefined) return undefined
  const multiplier =
    timeStep.multiplier === undefined ? 1 : Number(timeStep.multiplier)
  if (!Number.isInteger(multiplier) || multiplier <= 0) return undefined
  return seconds * multiplier * 1000
}

/** The mark of a value, see {@link RunKind} */
export function getRunKind(
  datum: Pick<Partial<TableSeriesData>, 'flagQuality' | 'flagEdit'>,
): RunKind | undefined {
  if (datum.flagEdit === 'Persistent Unreliable') return 'persistent-unreliable'
  if (datum.flagQuality === 'UNRELIABLE') return 'unreliable'
  if (datum.flagQuality === 'DOUBTFUL') return 'doubtful'
  return undefined
}

function getDatum(row: TableData, id: string) {
  // A row that is new and not saved has no event yet: its empty cell is no
  // gap in the series. The value that is typed in it is a change, not here.
  if (row.isNewRow) return undefined
  const datum = row[id]
  return datum === undefined || datum instanceof Date ? undefined : datum
}

/**
 * The step when the series itself shows it: its times are on the step,
 * counted from its first time, and most of its events are one step after
 * the one before. A header can name a finer step than the series has, such
 * as an hour for values every three hours: the times between them were then
 * never due. A step of a day is not as long as the others when the clock
 * changes; the times then do not fit. In doubt nothing is said about times
 * without an event.
 */
function checkStep(
  rows: readonly TableData[],
  id: string,
  step: number | undefined,
) {
  if (step === undefined) return undefined
  let first: number | undefined
  let previous: number | undefined
  let intervals = 0
  let singleSteps = 0
  for (const row of rows) {
    if (getDatum(row, id) === undefined) continue
    const time = row.date.getTime()
    first ??= time
    if ((time - first) % step !== 0) return undefined
    if (previous !== undefined) {
      intervals++
      if (time - previous === step) singleSteps++
    }
    previous = time
  }
  return singleSteps * 2 > intervals ? step : undefined
}

/** The values of the series: where they are, and whether a user made any */
function markValues(
  rows: readonly TableData[],
  id: string,
  cells: SeriesCells,
) {
  for (let index = 0; index < rows.length; index++) {
    const datum = getDatum(rows[index], id)
    if (datum === undefined) continue
    if (datum.user?.trim()) cells.hasUsers = true
    if (!hasCellValue(datum)) continue
    cells.kinds[index] = CellKind.Value
    if (cells.firstValue < 0) cells.firstValue = index
    cells.lastValue = index
  }
}

/** What is open while the rows between the first and last value are read */
interface Reading {
  cells: SeriesCells
  step: number | undefined
  run?: FlagRun
  gap?: SeriesGap
  previousValueTime: number
  valueCount: number
  sharedKind?: RunKind
}

/** A value ends the gap before it, and goes on with a run or starts one */
function readValue(
  reading: Reading,
  datum: Partial<TableSeriesData>,
  index: number,
  time: number,
) {
  const { cells, step, gap } = reading
  // With a fixed step every time between the two values was due
  if (gap && step !== undefined) {
    gap.from = reading.previousValueTime + step
    gap.to = time - step
    gap.count = (time - reading.previousValueTime) / step - 1
  }
  reading.gap = undefined
  reading.previousValueTime = time

  const kind = getRunKind(datum)
  if (kind || datum.flagEdit === 'Accumulation Reset') cells.hasShapes = true
  if (reading.valueCount === 0) reading.sharedKind = kind
  else if (reading.sharedKind !== kind) reading.sharedKind = undefined
  reading.valueCount++

  if (reading.run && reading.run.kind === kind) {
    reading.run.end = index
    reading.run.count++
  } else if (kind) {
    reading.run = { kind, start: index, end: index, count: 1 }
    cells.runs.push(reading.run)
  } else {
    reading.run = undefined
  }
}

/** A time without a value ends the run, and goes on with a gap or starts one */
function readGap(reading: Reading, index: number, time: number) {
  reading.cells.kinds[index] = CellKind.Gap
  reading.run = undefined
  if (reading.gap) {
    reading.gap.end = index
    reading.gap.to = time
    reading.gap.count++
  } else {
    reading.gap = { start: index, end: index, from: time, to: time, count: 1 }
    reading.cells.gaps.push(reading.gap)
  }
}

function createSeriesCells(
  rows: readonly TableData[],
  id: string,
  timeStep: number | undefined,
): SeriesCells {
  const count = rows.length
  const kinds = new Uint8Array(count)
  const runOfRow = new Int32Array(count).fill(-1)
  const cells: SeriesCells = {
    kinds,
    firstValue: -1,
    lastValue: -1,
    runs: [],
    runOfRow,
    gaps: [],
    hasShapes: false,
    hasUsers: false,
  }
  markValues(rows, id, cells)
  if (cells.firstValue < 0) return cells

  const step = checkStep(rows, id, timeStep)
  const firstTime = rows[cells.firstValue].date.getTime()
  const reading: Reading = {
    cells,
    step,
    previousValueTime: firstTime,
    valueCount: 0,
  }
  for (let index = cells.firstValue; index <= cells.lastValue; index++) {
    const datum = getDatum(rows[index], id)
    const time = rows[index].date.getTime()
    if (datum !== undefined && kinds[index] === CellKind.Value) {
      readValue(reading, datum, index, time)
      continue
    }
    // An event without a value, or a time that was due and has no event
    const isDue = step !== undefined && (time - firstTime) % step === 0
    if (datum !== undefined || isDue) readGap(reading, index, time)
  }

  cells.runs.forEach((item, runIndex) => {
    runOfRow.fill(runIndex, item.start, item.end + 1)
  })
  if (reading.valueCount > 1 && reading.sharedKind) {
    cells.allFlagged = reading.sharedKind
  }
  return cells
}

/**
 * The cells of each series in the rows. `timeSteps` has the step of the
 * series with a fixed one, see {@link getFixedStep}.
 *
 * - No value before the first or after the last value of a series: blank,
 *   whether FEWS sent an event with a flag there or nothing.
 * - An event without a value between two values: a gap. For a series with a
 *   fixed step also a time that was due and has no event. A time that was
 *   not due, such as the hours between the values of a 3-hour series, is
 *   blank.
 * - Values with the same mark that follow each other are a run. It ends at a
 *   gap, at another mark and at a value without a mark; not at a time the
 *   series has nothing for.
 */
export function createTableCells(
  rows: readonly TableData[],
  seriesIds: readonly string[],
  timeSteps: ReadonlyMap<string, number | undefined> = new Map(),
): TableCells {
  const rowOfTime = new Map<number, number>()
  rows.forEach((row, index) => rowOfTime.set(row.date.getTime(), index))
  return {
    rowOfTime,
    series: new Map(
      seriesIds.map((id) => [
        id,
        createSeriesCells(rows, id, timeSteps.get(id)),
      ]),
    ),
  }
}

/** The place of a value in its run, counted from the earliest: 1 is the first */
export function getRunPosition(
  cells: SeriesCells,
  run: FlagRun,
  row: number,
): number {
  let position = 0
  for (let index = run.start; index <= row && index <= run.end; index++) {
    if (cells.kinds[index] === CellKind.Value) position++
  }
  return position
}

/** The gap a row is in */
export function findGap(cells: SeriesCells, row: number) {
  return cells.gaps.find((gap) => row >= gap.start && row <= gap.end)
}

/** Where the values of a series start and stop, for the header of its column */
export interface SeriesRange {
  /** The series has no value in the rows */
  isEmpty: boolean
  /** The time of the first value, when it is later than the first row */
  from?: number
  /** The time of the last value, when it is earlier than the last row */
  to?: number
}

/**
 * What the header of a column says of the range of its series. Only what is
 * certain: nothing about a side where more rows can be loaded, which can
 * have values of the series. Nothing either where the series starts or stops
 * with the table.
 */
export function getSeriesRange(
  cells: SeriesCells | undefined,
  rows: readonly TableData[],
  canLoadMore: { before: boolean; after: boolean },
): SeriesRange {
  if (!cells || rows.length === 0) return { isEmpty: false }
  if (cells.firstValue < 0) {
    return { isEmpty: !canLoadMore.before && !canLoadMore.after }
  }
  const range: SeriesRange = { isEmpty: false }
  if (cells.firstValue > 0 && !canLoadMore.before) {
    range.from = rows[cells.firstValue].date.getTime()
  }
  if (cells.lastValue < rows.length - 1 && !canLoadMore.after) {
    range.to = rows[cells.lastValue].date.getTime()
  }
  return range
}

/**
 * Whether a cell of a run has the shape of its mark: the first cell of the
 * run as the table shows it, and the first cell in view when that one has
 * scrolled away. The others only have the line.
 */
export function hasRunShape(
  run: FlagRun,
  row: number,
  descending: boolean,
  firstRowInView: number,
): boolean {
  return row === (descending ? run.end : run.start) || row === firstRowInView
}
