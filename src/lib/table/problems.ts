import {
  CellKind,
  type FlagRun,
  type RunKind,
  type SeriesCells,
  type TableCells,
} from './seriesCells'
import type { TableData } from './tableData'

// What needs a look in the rows of a table: a stretch of cells of one series,
// not each cell. Made once for each update of the rows, from the cells of
// `seriesCells.ts`; the changes that are not saved are added while editing.
// The step to the next problem and the marks along the rows both read it.
//
// Rows are those in date order, earliest first, whatever the sort order is.

/** In the order of the menu; a problem of an earlier kind goes first */
export const problemKinds = [
  'unsaved',
  'gap',
  'unreliable',
  'doubtful',
  'comment',
] as const
export type ProblemKind = (typeof problemKinds)[number]

/** A comment is no problem, unless the user wants to step through them */
export const defaultProblemKinds: readonly ProblemKind[] = [
  'unsaved',
  'gap',
  'unreliable',
  'doubtful',
]

export interface TableProblem {
  kind: ProblemKind
  seriesId: string
  /** The place of the series in the columns, from 0 */
  column: number
  /** The first and last row of it, both included */
  start: number
  end: number
  /** The first and last time of it; of a gap also times without a row */
  from: number
  to: number
  /** The number of values or times in it */
  count: number
  /** Every value of the series has this flag: the header says so */
  whole: boolean
}

/** A cell, as a place to step from */
export interface ProblemPlace {
  row: number
  /** -1 is before the first column */
  column: number
}

const kindOfRun: Record<RunKind, ProblemKind> = {
  doubtful: 'doubtful',
  unreliable: 'unreliable',
  'persistent-unreliable': 'unreliable',
}

function timeOf(rows: readonly TableData[], row: number) {
  return rows[row].date.getTime()
}

/** No value and no gap between two rows: only times the series has nothing at */
function isBlankBetween(cells: SeriesCells, start: number, end: number) {
  for (let row = start + 1; row < end; row++) {
    if (cells.kinds[row] !== CellKind.Blank) return false
  }
  return true
}

function createRunProblem(
  rows: readonly TableData[],
  seriesId: string,
  column: number,
  run: FlagRun,
): TableProblem {
  return {
    kind: kindOfRun[run.kind],
    seriesId,
    column,
    start: run.start,
    end: run.end,
    from: timeOf(rows, run.start),
    to: timeOf(rows, run.end),
    count: run.count,
    whole: false,
  }
}

/**
 * The runs of flags of a series. Unreliable and persistent unreliable values
 * that follow each other are one problem. A series of which every value has
 * the same flag is one problem, also when gaps cut it into runs.
 */
function getRunProblems(
  rows: readonly TableData[],
  seriesId: string,
  column: number,
  cells: SeriesCells,
): TableProblem[] {
  if (cells.runs.length === 0) return []
  if (cells.allFlagged) {
    return [
      {
        kind: kindOfRun[cells.allFlagged],
        seriesId,
        column,
        start: cells.firstValue,
        end: cells.lastValue,
        from: timeOf(rows, cells.firstValue),
        to: timeOf(rows, cells.lastValue),
        count: cells.runs.reduce((count, run) => count + run.count, 0),
        whole: true,
      },
    ]
  }
  const problems: TableProblem[] = []
  for (const run of cells.runs) {
    const previous = problems.at(-1)
    if (
      previous?.kind === kindOfRun[run.kind] &&
      isBlankBetween(cells, previous.end, run.start)
    ) {
      previous.end = run.end
      previous.to = timeOf(rows, run.end)
      previous.count += run.count
    } else {
      problems.push(createRunProblem(rows, seriesId, column, run))
    }
  }
  return problems
}

/** Rows that follow each other are one problem */
function getStretchProblems(
  rows: readonly TableData[],
  seriesId: string,
  column: number,
  kind: ProblemKind,
  problemRows: Iterable<number>,
): TableProblem[] {
  const problems: TableProblem[] = []
  for (const row of problemRows) {
    const previous = problems.at(-1)
    if (previous?.end === row - 1) {
      previous.end = row
      previous.to = timeOf(rows, row)
      previous.count++
    } else {
      const time = timeOf(rows, row)
      problems.push({
        kind,
        seriesId,
        column,
        start: row,
        end: row,
        from: time,
        to: time,
        count: 1,
        whole: false,
      })
    }
  }
  return problems
}

function* getCommentRows(rows: readonly TableData[], seriesId: string) {
  for (let row = 0; row < rows.length; row++) {
    const datum = rows[row][seriesId]
    if (datum === undefined || datum instanceof Date) continue
    if (datum.comment?.trim()) yield row
  }
}

/**
 * The gaps, the runs of flags and the comments of the series, in no order.
 * A gap is that of the model: a time that is missing without a row is part
 * of the gap next to it, and where no row exists at all there is no gap.
 */
export function createSeriesProblems(
  rows: readonly TableData[],
  seriesIds: readonly string[],
  cells: TableCells,
): TableProblem[] {
  const problems: TableProblem[] = []
  seriesIds.forEach((seriesId, column) => {
    const series = cells.series.get(seriesId)
    if (!series) return
    for (const gap of series.gaps) {
      problems.push({
        kind: 'gap',
        seriesId,
        column,
        start: gap.start,
        end: gap.end,
        from: gap.from,
        to: gap.to,
        count: gap.count,
        whole: false,
      })
    }
    // One by one: a spread of very many runs is too much for a call
    for (const problem of getRunProblems(rows, seriesId, column, series)) {
      problems.push(problem)
    }
    const comments = getCommentRows(rows, seriesId)
    for (const problem of getStretchProblems(
      rows,
      seriesId,
      column,
      'comment',
      comments,
    )) {
      problems.push(problem)
    }
  })
  return problems
}

/**
 * The changes that are not saved. `unsavedRows` has the rows with a change
 * for each series; rows that follow each other are one problem.
 */
export function createUnsavedProblems(
  rows: readonly TableData[],
  seriesIds: readonly string[],
  unsavedRows: ReadonlyMap<string, readonly number[]>,
): TableProblem[] {
  const problems: TableProblem[] = []
  seriesIds.forEach((seriesId, column) => {
    const changed = unsavedRows.get(seriesId)
    if (!changed?.length) return
    const sorted = [...new Set(changed)].sort((a, b) => a - b)
    for (const problem of getStretchProblems(
      rows,
      seriesId,
      column,
      'unsaved',
      sorted,
    )) {
      problems.push(problem)
    }
  })
  return problems
}

/** The first cell of a problem as the table shows it */
export function getProblemRow(problem: TableProblem, descending: boolean) {
  return descending ? problem.end : problem.start
}

/** Below zero when `a` is shown above `b`, or left of it in the same row */
function comparePlaces(a: ProblemPlace, b: ProblemPlace, descending: boolean) {
  if (a.row !== b.row) return descending ? b.row - a.row : a.row - b.row
  return a.column - b.column
}

/**
 * The problems as the table shows them: by the row of their first cell, from
 * the top, and in a row by column. So several series with a problem that
 * starts at the same time are a stop each. Of two problems in one cell, the
 * kind that is earlier in {@link problemKinds} goes first.
 */
export function orderProblems(
  problems: readonly TableProblem[],
  descending: boolean,
): TableProblem[] {
  const place = (problem: TableProblem) => ({
    row: getProblemRow(problem, descending),
    column: problem.column,
  })
  return [...problems].sort(
    (a, b) =>
      comparePlaces(place(a), place(b), descending) ||
      problemKinds.indexOf(a.kind) - problemKinds.indexOf(b.kind),
  )
}

/** The number of problems of each kind */
export function countProblems(
  problems: readonly TableProblem[],
): Record<ProblemKind, number> {
  const counts: Record<ProblemKind, number> = {
    unsaved: 0,
    gap: 0,
    unreliable: 0,
    doubtful: 0,
    comment: 0,
  }
  for (const problem of problems) counts[problem.kind]++
  return counts
}

/** The number of problems, in order, that start before or at a place */
function countUpTo(
  ordered: readonly TableProblem[],
  place: ProblemPlace,
  descending: boolean,
  inclusive: boolean,
) {
  let low = 0
  let high = ordered.length
  while (low < high) {
    const middle = (low + high) >> 1
    const problem = ordered[middle]
    const order = comparePlaces(
      { row: getProblemRow(problem, descending), column: problem.column },
      place,
      descending,
    )
    if (order < 0 || (inclusive && order === 0)) low = middle + 1
    else high = middle
  }
  return low
}

export interface ProblemStep {
  /** The place of the problem in the ordered list */
  index: number
  /** It went on from the other end of the table */
  wrapped: boolean
}

/**
 * The next or previous problem from a cell, in a list of
 * {@link orderProblems}. A problem that starts in the cell itself is not the
 * next one. After the last it goes on with the first, and the other way
 * round. Looks it up by halving, not by reading the list.
 */
export function stepProblem(
  ordered: readonly TableProblem[],
  from: ProblemPlace,
  direction: 1 | -1,
  descending: boolean,
): ProblemStep | undefined {
  if (ordered.length === 0) return undefined
  if (direction === 1) {
    const index = countUpTo(ordered, from, descending, true)
    return index < ordered.length
      ? { index, wrapped: false }
      : { index: 0, wrapped: true }
  }
  const index = countUpTo(ordered, from, descending, false) - 1
  return index >= 0
    ? { index, wrapped: false }
    : { index: ordered.length - 1, wrapped: true }
}
