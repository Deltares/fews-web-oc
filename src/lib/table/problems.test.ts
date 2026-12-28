import { describe, expect, it } from 'vite-plus/test'
import {
  countProblems,
  createSeriesProblems,
  createUnsavedProblems,
  orderProblems,
  stepProblem,
  type TableProblem,
} from './problems'
import { createTableCells } from './seriesCells'
import type { TableData, TableSeriesData } from './tableData'

const hour = 3_600_000
const start = Date.UTC(2025, 0, 10)

/** A value, an event without a value (null) or no event at all (undefined) */
type Cell = number | null | undefined | Partial<TableSeriesData>

const unreliable = (y: number | null): Partial<TableSeriesData> => ({
  y,
  flagQuality: 'UNRELIABLE',
  flagEdit: 'Unreliable',
})
const persistent = (y: number): Partial<TableSeriesData> => ({
  y,
  flagQuality: 'UNRELIABLE',
  flagEdit: 'Persistent Unreliable',
})
const doubtful = (y: number): Partial<TableSeriesData> => ({
  y,
  flagQuality: 'DOUBTFUL',
  flagEdit: 'Doubtful',
})
const comment = (y: number | null): Partial<TableSeriesData> => ({
  y,
  comment: 'checked',
})

/** Rows of an hourly table; a row no series has an event at is left out */
function rowsOf(series: Record<string, Cell[]>): TableData[] {
  const count = Math.max(...Object.values(series).map((cells) => cells.length))
  const rows: TableData[] = []
  for (let index = 0; index < count; index++) {
    const row: TableData = { date: new Date(start + index * hour) }
    for (const [id, cells] of Object.entries(series)) {
      const cell = cells[index]
      if (cell === undefined) continue
      row[id] = typeof cell === 'object' && cell !== null ? cell : { y: cell }
    }
    if (Object.keys(row).length > 1) rows.push(row)
  }
  return rows
}

function problemsOf(
  series: Record<string, Cell[]>,
  steps: Record<string, number> = {},
) {
  const rows = rowsOf(series)
  const ids = Object.keys(series)
  const cells = createTableCells(rows, ids, new Map(Object.entries(steps)))
  return { rows, ids, problems: createSeriesProblems(rows, ids, cells) }
}

/** "gap s1 2-3": the kind, the series and the rows */
function textOf(problem: TableProblem) {
  const rows =
    problem.start === problem.end
      ? `${problem.start}`
      : `${problem.start}-${problem.end}`
  return `${problem.kind} ${problem.seriesId} ${rows}`
}

function textsOf(problems: readonly TableProblem[], descending = false) {
  return orderProblems(problems, descending).map(textOf)
}

describe('the problems of the series', () => {
  it('has one problem for a run of values with the same flag', () => {
    const values = Array.from({ length: 80 }, (_, index) => unreliable(index))
    const { problems } = problemsOf({ s1: [1, ...values, 2] })

    expect(textsOf(problems)).toEqual(['unreliable s1 1-80'])
    expect(problems[0]).toMatchObject({
      count: 80,
      from: start + hour,
      to: start + 80 * hour,
      whole: false,
    })
  })

  it('takes unreliable and persistent unreliable values together', () => {
    const { problems } = problemsOf({
      s1: [1, unreliable(2), persistent(3), persistent(4), unreliable(5), 6],
    })

    expect(textsOf(problems)).toEqual(['unreliable s1 1-4'])
    expect(problems[0].count).toBe(4)
  })

  it('starts another problem where the flag changes or a value has none', () => {
    const { problems } = problemsOf({
      s1: [1, unreliable(2), doubtful(3), doubtful(4), 5, doubtful(6), 7],
    })

    expect(textsOf(problems)).toEqual([
      'unreliable s1 1',
      'doubtful s1 2-3',
      'doubtful s1 5',
    ])
  })

  it('has one problem for a series that is flagged as a whole', () => {
    const { problems } = problemsOf({
      s1: [unreliable(1), unreliable(2), null, unreliable(3), unreliable(4)],
      s2: [1, 2, 3, 4, 5],
    })

    expect(textsOf(problems)).toEqual(['unreliable s1 0-4', 'gap s1 2'])
    expect(problems.find(({ kind }) => kind === 'unreliable')).toMatchObject({
      whole: true,
      count: 4,
    })
  })

  it('has a gap as one problem, with the times that have no row', () => {
    // No series has an event at the third and fourth hour
    const { problems } = problemsOf(
      { s1: [1, null, undefined, undefined, null, 6] },
      { s1: hour },
    )

    expect(textsOf(problems)).toEqual(['gap s1 1-2'])
    expect(problems[0]).toMatchObject({
      from: start + hour,
      to: start + 4 * hour,
      count: 4,
    })
  })

  it('has no gap where no row exists at all between two values', () => {
    const { problems } = problemsOf(
      { s1: [1, 2, undefined, undefined, 5, 6] },
      { s1: hour },
    )

    expect(problems).toEqual([])
  })

  it('has no gap at the edge of the loaded rows', () => {
    const series = { s1: [null, null, 1, 2, null], s2: [1, 2, 3, 4, 5] }

    expect(problemsOf(series).problems).toEqual([])
  })

  it('has a gap where more rows show a value after it', () => {
    const { problems } = problemsOf({
      s1: [null, null, 1, 2, null, 3],
      s2: [1, 2, 3, 4, 5, 6],
    })

    expect(textsOf(problems)).toEqual(['gap s1 4'])
  })

  it('has comments that follow each other as one problem', () => {
    const { problems } = problemsOf({
      s1: [comment(null), 1, comment(2), comment(3), 4],
    })

    expect(textsOf(problems)).toEqual(['comment s1 0', 'comment s1 2-3'])
  })

  it('counts the problems of each kind', () => {
    const { problems } = problemsOf({
      s1: [1, null, doubtful(2), 3, null, comment(4)],
    })

    expect(countProblems(problems)).toEqual({
      unsaved: 0,
      gap: 2,
      unreliable: 0,
      doubtful: 1,
      comment: 1,
    })
  })
})

describe('the changes that are not saved', () => {
  it('are a problem of their own inside a run', () => {
    const { rows, ids, problems } = problemsOf({
      s1: [1, unreliable(2), unreliable(3), unreliable(4), unreliable(5), 6],
    })
    const unsaved = createUnsavedProblems(rows, ids, new Map([['s1', [3, 2]]]))

    expect(textsOf([...problems, ...unsaved])).toEqual([
      'unreliable s1 1-4',
      'unsaved s1 2-3',
    ])
    expect(unsaved[0].count).toBe(2)
  })

  it('are a problem for each stretch and each series', () => {
    const { rows, ids } = problemsOf({ s1: [1, 2, 3, 4], s2: [1, 2, 3, 4] })
    const unsaved = createUnsavedProblems(
      rows,
      ids,
      new Map([
        ['s2', [0]],
        ['s1', [0, 1, 3, 3]],
      ]),
    )

    expect(textsOf(unsaved)).toEqual([
      'unsaved s1 0-1',
      'unsaved s2 0',
      'unsaved s1 3',
    ])
  })
})

describe('the order of the problems', () => {
  const series = {
    s1: [1, 2, doubtful(3), doubtful(4), 5, 6],
    s2: [1, null, null, 2, 3, 4],
    s3: [1, 2, unreliable(3), 4, null, 6],
  }

  it('goes by time, and by column for problems that start together', () => {
    expect(textsOf(problemsOf(series).problems)).toEqual([
      'gap s2 1-2',
      'doubtful s1 2-3',
      'unreliable s3 2',
      'gap s3 4',
    ])
  })

  it('goes by the first cell as shown when the latest row is on top', () => {
    expect(textsOf(problemsOf(series).problems, true)).toEqual([
      'gap s3 4',
      'doubtful s1 2-3',
      'gap s2 1-2',
      'unreliable s3 2',
    ])
  })

  it('has the change that is not saved before the flag of the same cell', () => {
    const { rows, ids, problems } = problemsOf(series)
    const unsaved = createUnsavedProblems(rows, ids, new Map([['s1', [2]]]))

    expect(textsOf([...problems, ...unsaved]).slice(1, 3)).toEqual([
      'unsaved s1 2',
      'doubtful s1 2-3',
    ])
  })
})

describe('the step to the next problem', () => {
  const { problems } = problemsOf({
    s1: [1, 2, doubtful(3), doubtful(4), 5, 6],
    s2: [1, null, null, 2, 3, 4],
    s3: [1, 2, unreliable(3), 4, null, 6],
  })
  const ascending = orderProblems(problems, false)
  const descending = orderProblems(problems, true)

  it('goes to the first problem below the top of the view', () => {
    expect(stepProblem(ascending, { row: 0, column: -1 }, 1, false)).toEqual({
      index: 0,
      wrapped: false,
    })
    expect(stepProblem(ascending, { row: 2, column: -1 }, 1, false)).toEqual({
      index: 1,
      wrapped: false,
    })
  })

  it('goes on from a cell, not to the problem of that cell', () => {
    expect(stepProblem(ascending, { row: 2, column: 0 }, 1, false)).toEqual({
      index: 2,
      wrapped: false,
    })
    expect(stepProblem(ascending, { row: 2, column: 2 }, -1, false)).toEqual({
      index: 1,
      wrapped: false,
    })
  })

  it('goes round at the end and at the start', () => {
    expect(stepProblem(ascending, { row: 4, column: 2 }, 1, false)).toEqual({
      index: 0,
      wrapped: true,
    })
    expect(stepProblem(ascending, { row: 0, column: 0 }, -1, false)).toEqual({
      index: 3,
      wrapped: true,
    })
  })

  it('goes down the table when the latest row is on top', () => {
    // Row 5 is on top; the gap of s3 in row 4 is the first below it
    expect(stepProblem(descending, { row: 5, column: -1 }, 1, true)).toEqual({
      index: 0,
      wrapped: false,
    })
    expect(stepProblem(descending, { row: 3, column: 0 }, 1, true)).toEqual({
      index: 2,
      wrapped: false,
    })
    expect(stepProblem(descending, { row: 3, column: 0 }, -1, true)).toEqual({
      index: 0,
      wrapped: false,
    })
  })

  it('has no step without problems', () => {
    expect(stepProblem([], { row: 0, column: -1 }, 1, false)).toBeUndefined()
  })

  it('finds the same problem as reading the whole list, in a long one', () => {
    const many: TableProblem[] = Array.from({ length: 5000 }, (_, index) => ({
      kind: 'gap',
      seriesId: `s${index % 7}`,
      column: index % 7,
      start: Math.floor(index / 3),
      end: Math.floor(index / 3),
      from: 0,
      to: 0,
      count: 1,
      whole: false,
    }))
    const ordered = orderProblems(many, false)
    for (const row of [0, 1, 500, 1666, 1667]) {
      for (const column of [-1, 0, 3, 6]) {
        const expected = ordered.findIndex(
          (problem) =>
            problem.start > row ||
            (problem.start === row && problem.column > column),
        )
        expect(stepProblem(ordered, { row, column }, 1, false)?.index).toBe(
          Math.max(expected, 0),
        )
      }
    }
  })
})

describe('a row that is new and not saved', () => {
  it('is no gap in a series without a time step while it is empty', () => {
    const rows = rowsOf({ s1: [1, 2, 3, 4] })
    // As the table inserts it: between two rows, with an empty cell
    rows.splice(2, 0, {
      date: new Date(start + 1.5 * hour),
      isNewRow: {},
      s1: { y: null },
    })
    const cells = createTableCells(rows, ['s1'])

    expect(createSeriesProblems(rows, ['s1'], cells)).toEqual([])
  })

  it('does not end a run of flags', () => {
    const rows = rowsOf({ s1: [1, doubtful(2), doubtful(3), 4] })
    rows.splice(2, 0, {
      date: new Date(start + 1.5 * hour),
      isNewRow: {},
      s1: { y: null },
    })
    const cells = createTableCells(rows, ['s1'])

    expect(createSeriesProblems(rows, ['s1'], cells).map(textOf)).toEqual([
      'doubtful s1 1-3',
    ])
  })
})

describe('very many problems', () => {
  it('lists the runs of a series that changes its flag at every other row', () => {
    // More runs than a call takes arguments
    const count = 300_000
    const rows: TableData[] = Array.from({ length: count }, (_, index) => ({
      date: new Date(start + index * hour),
      s1: index % 2 === 0 ? doubtful(index) : { y: index },
    }))
    const cells = createTableCells(rows, ['s1'])

    expect(createSeriesProblems(rows, ['s1'], cells)).toHaveLength(count / 2)
    const changed = Array.from({ length: count / 2 }, (_, index) => index * 2)
    expect(
      createUnsavedProblems(rows, ['s1'], new Map([['s1', changed]])),
    ).toHaveLength(count / 2)
  })
})
