import { describe, expect, it } from 'vite-plus/test'
import {
  CellKind,
  createTableCells,
  findGap,
  getFixedStep,
  getRunKind,
  getRunPosition,
  getSeriesRange,
  hasRunShape,
  type SeriesCells,
} from './seriesCells'
import type { TableData, TableSeriesData } from './tableData'

const hour = 3_600_000
const start = Date.UTC(2025, 0, 10)

/** A value, an event without a value (null) or no event at all (undefined) */
type Cell = number | null | undefined | Partial<TableSeriesData>

const unreliable = (y: number | null): Partial<TableSeriesData> => ({
  y,
  flag: '6',
  flagQuality: 'UNRELIABLE',
  flagEdit: 'Unreliable',
})
const doubtful = (y: number): Partial<TableSeriesData> => ({
  y,
  flag: '3',
  flagQuality: 'DOUBTFUL',
  flagEdit: 'Doubtful',
})
/** How FEWS fills the times after the last value of a series */
const completed = unreliable(null)

/** Rows of an hourly table, or at `times`; a row no series has is left out */
function rowsOf(series: Record<string, Cell[]>, times?: number[]): TableData[] {
  const count = Math.max(...Object.values(series).map((cells) => cells.length))
  const rows: TableData[] = []
  for (let index = 0; index < count; index++) {
    const date = new Date(times ? times[index] : start + index * hour)
    const row: TableData = { date }
    for (const [id, cells] of Object.entries(series)) {
      const cell = cells[index]
      if (cell === undefined) continue
      row[id] = typeof cell === 'object' && cell !== null ? cell : { y: cell }
    }
    if (Object.keys(row).length > 1) rows.push(row)
  }
  return rows
}

function cellsOf(
  series: Record<string, Cell[]>,
  steps: Record<string, number> = {},
  times?: number[],
) {
  const rows = rowsOf(series, times)
  const table = createTableCells(
    rows,
    Object.keys(series),
    new Map(Object.entries(steps)),
  )
  return { rows, table, of: (id: string) => table.series.get(id)! }
}

/** The kinds as text: "." blank, "v" value, "g" gap */
function kindsOf(cells: SeriesCells) {
  return Array.from(cells.kinds, (kind) => '.vg'[kind]).join('')
}

describe('getFixedStep', () => {
  it('gives the length of a step of seconds, minutes, hours, days or weeks', () => {
    expect(getFixedStep({ unit: 'second', multiplier: '600' })).toBe(600_000)
    expect(getFixedStep({ unit: 'minute', multiplier: '15' })).toBe(900_000)
    expect(getFixedStep({ unit: 'hour' })).toBe(hour)
    expect(getFixedStep({ unit: 'Hour', multiplier: '3' })).toBe(3 * hour)
    expect(getFixedStep({ unit: 'day' })).toBe(24 * hour)
    expect(getFixedStep({ unit: 'week' })).toBe(7 * 24 * hour)
  })

  it('gives nothing when the times that are due cannot be told', () => {
    expect(getFixedStep(undefined)).toBeUndefined()
    expect(getFixedStep({ unit: 'nonequidistant' })).toBeUndefined()
    expect(getFixedStep({ unit: 'month' })).toBeUndefined()
    expect(getFixedStep({ unit: 'year' })).toBeUndefined()
    expect(getFixedStep({ times: '06:00 18:00' })).toBeUndefined()
    expect(getFixedStep({ minutes: '10 40' })).toBeUndefined()
    expect(getFixedStep({ unit: 'hour', multiplier: '0' })).toBeUndefined()
    expect(getFixedStep({ unit: 'hour', multiplier: '1.5' })).toBeUndefined()
  })
})

describe('getRunKind', () => {
  it('gives doubtful and unreliable values a mark, reliable ones none', () => {
    expect(getRunKind(doubtful(1))).toBe('doubtful')
    expect(getRunKind(unreliable(1))).toBe('unreliable')
    expect(
      getRunKind({
        flagQuality: 'UNRELIABLE',
        flagEdit: 'Persistent Unreliable',
      }),
    ).toBe('persistent-unreliable')
    expect(
      getRunKind({ flagQuality: 'RELIABLE', flagEdit: 'Reliable' }),
    ).toBeUndefined()
    expect(getRunKind({})).toBeUndefined()
  })
})

describe('outside the range of a series', () => {
  it('is blank, whether FEWS sends an event with a flag or nothing', () => {
    const { of } = cellsOf({
      // A hindcast: FEWS fills the times after its last value
      filled: [1, 2, 3, completed, completed, completed],
      // A forecast: only its values
      bare: [undefined, undefined, undefined, 4, 5, 6],
      other: [0, 0, 0, 0, 0, 0],
    })
    expect(kindsOf(of('filled'))).toBe('vvv...')
    expect(kindsOf(of('bare'))).toBe('...vvv')
    expect(of('filled')).toMatchObject({ firstValue: 0, lastValue: 2 })
    expect(of('bare')).toMatchObject({ firstValue: 3, lastValue: 5 })
    expect(of('filled').gaps).toEqual([])
    expect(of('filled').runs).toEqual([])
  })

  it('is blank before the first value too', () => {
    const { of } = cellsOf({ a: [null, completed, 1, 2] })
    expect(kindsOf(of('a'))).toBe('..vv')
  })

  it('is all there is for a series without values', () => {
    const { of } = cellsOf({
      empty: [completed, null, completed],
      none: [],
      other: [1, 2, 3],
    })
    expect(kindsOf(of('empty'))).toBe('...')
    expect(kindsOf(of('none'))).toBe('...')
    expect(of('none')).toMatchObject({ firstValue: -1, lastValue: -1 })
    expect(of('empty').gaps).toEqual([])
  })

  it('has no gap or run for a series with one value', () => {
    const { of } = cellsOf(
      { a: [null, 5, null], other: [1, 1, 1] },
      { a: hour },
    )
    expect(kindsOf(of('a'))).toBe('.v.')
    expect(of('a').gaps).toEqual([])
    expect(of('a').allFlagged).toBeUndefined()
  })

  it('gives a table without rows nothing', () => {
    const table = createTableCells([], ['a'])
    expect(table.series.get('a')?.kinds).toHaveLength(0)
    expect(table.rowOfTime.size).toBe(0)
  })
})

describe('a gap', () => {
  it('is an event without a value between two values', () => {
    const { of, table } = cellsOf({ a: [1, null, completed, 4, 5] })
    expect(kindsOf(of('a'))).toBe('vggvv')
    expect(of('a').gaps).toEqual([
      { start: 1, end: 2, from: start + hour, to: start + 2 * hour, count: 2 },
    ])
    expect(findGap(of('a'), 2)).toBe(of('a').gaps[0])
    expect(findGap(of('a'), 3)).toBeUndefined()
    expect(table.rowOfTime.get(start + 2 * hour)).toBe(2)
  })

  it('is a time that was due and has no event, for a fixed step', () => {
    const { of } = cellsOf(
      {
        a: [1, undefined, undefined, 4, 5, 6, 7],
        other: [0, 0, 0, 0, 0, 0, 0],
      },
      { a: hour },
    )
    expect(kindsOf(of('a'))).toBe('vggvvvv')
    expect(of('a').gaps[0]).toMatchObject({ count: 2, from: start + hour })
  })

  it('is not a time between the values of a series with longer steps', () => {
    const { of } = cellsOf(
      {
        // Every three hours, in a table of hours: the value at 06:00 is missing
        slow: Array.from({ length: 16 }, (_, index) =>
          index % 3 === 0 && index !== 6 ? index : undefined,
        ),
        fast: Array.from({ length: 16 }, () => 0),
      },
      { slow: 3 * hour, fast: hour },
    )
    expect(kindsOf(of('slow'))).toBe('v..v..g..v..v..v')
    expect(of('slow').gaps).toEqual([
      {
        start: 6,
        end: 6,
        from: start + 6 * hour,
        to: start + 6 * hour,
        count: 1,
      },
    ])
    expect(kindsOf(of('fast'))).toBe('v'.repeat(16))
  })

  it('counts the times that were due, also those without a row', () => {
    // An hourly series alone in the table: three hours have no row at all
    const times = [0, 1, 5, 6].map((index) => start + index * hour)
    const { of } = cellsOf({ a: [1, 2, 6, 7] }, { a: hour }, times)
    expect(kindsOf(of('a'))).toBe('vvvv')
    expect(of('a').gaps).toEqual([])
    // With one of them as an event without a value, the gap is all three
    const withEvent = [0, 1, 3, 5, 6, 7].map((index) => start + index * hour)
    const { of: ofEvent } = cellsOf(
      { a: [1, 2, null, 6, 7, 8] },
      { a: hour },
      withEvent,
    )
    expect(ofEvent('a').gaps).toEqual([
      {
        start: 2,
        end: 2,
        from: start + 2 * hour,
        to: start + 4 * hour,
        count: 3,
      },
    ])
  })

  it('is only an event without a value when the times are irregular', () => {
    const times = [0, 7, 22, 60, 61, 200].map((m) => start + m * 60_000)
    const { of } = cellsOf(
      { a: [1, undefined, 3, null, undefined, 6], other: [0, 0, 0, 0, 0, 0] },
      {},
      times,
    )
    expect(kindsOf(of('a'))).toBe('v.vg.v')
    expect(of('a').gaps).toEqual([
      { start: 3, end: 3, from: times[3], to: times[3], count: 1 },
    ])
  })

  it('is not told for a step the times of the series do not fit', () => {
    // A step of an hour, but one value is at a quarter past
    const times = [0, 60, 120, 195, 240].map((m) => start + m * 60_000)
    const { of } = cellsOf(
      { a: [1, undefined, undefined, 4, 5], other: [0, 0, 0, 0, 0] },
      { a: hour },
      times,
    )
    expect(kindsOf(of('a'))).toBe('v..vv')
  })

  it('is not told for a step of a day over a change of the clock', () => {
    // Days at midnight in Amsterdam: the day of 30 March 2025 has 23 hours
    const day = 24 * hour
    const midnight = Date.UTC(2025, 2, 27, 23)
    const times = [
      0,
      day,
      2 * day,
      3 * day - hour,
      4 * day - hour,
      5 * day - hour,
    ]
    const { of } = cellsOf(
      {
        daily: [1, undefined, 3, 4, undefined, 6],
        other: [0, 0, 0, 0, 0, 0],
      },
      { daily: day },
      times.map((time) => midnight + time),
    )
    expect(kindsOf(of('daily'))).toBe('v.vv.v')
    expect(of('daily').gaps).toEqual([])
  })

  it('is told for a step of a day while the clock does not change', () => {
    const day = 24 * hour
    const { of } = cellsOf(
      { daily: [1, undefined, 3, 4, 5], other: [0, 0, 0, 0, 0] },
      { daily: day },
      [0, 1, 2, 3, 4].map((index) => start + index * day),
    )
    expect(kindsOf(of('daily'))).toBe('vgvvv')
  })

  it('counts from the first time of a series whose step has an offset', () => {
    // Every six hours at 03:00, 09:00, ... in a table of hours
    const cells: Cell[] = Array.from({ length: 34 }, (_, index) =>
      index % 6 === 3 && index !== 9 ? index : undefined,
    )
    const { of } = cellsOf(
      { a: cells, other: Array.from({ length: 34 }, () => 0) },
      { a: 6 * hour },
    )
    expect(kindsOf(of('a'))).toBe('...v.....g.....v.....v.....v.....v')
  })

  it('is not a time between the values when the header names a finer step', () => {
    // The header says an hour, the values are there every three hours
    const everyThird = Array.from({ length: 13 }, (_, index) =>
      index % 3 === 0 ? index : undefined,
    )
    const { of } = cellsOf(
      { a: everyThird, other: Array.from({ length: 13 }, () => 0) },
      { a: hour, other: hour },
    )
    expect(kindsOf(of('a'))).toBe('v..v..v..v..v')
    expect(of('a').gaps).toEqual([])

    // The header says 15 minutes, the values are there every hour
    const quarter = hour / 4
    const times = Array.from(
      { length: 17 },
      (_, index) => start + index * quarter,
    )
    const hourly = Array.from({ length: 17 }, (_, index) =>
      index % 4 === 0 ? index : undefined,
    )
    const { of: ofQuarter } = cellsOf(
      { a: hourly, other: Array.from({ length: 17 }, () => 0) },
      { a: quarter, other: quarter },
      times,
    )
    expect(kindsOf(ofQuarter('a'))).toBe('v...v...v...v...v')
    expect(ofQuarter('a').gaps).toEqual([])
  })

  it('is still told in a series with several of them', () => {
    // Hourly, with the events of four hours missing in three places
    const missing = new Set([3, 9, 10, 15])
    const { of } = cellsOf(
      {
        a: Array.from({ length: 20 }, (_, index) =>
          missing.has(index) ? undefined : index,
        ),
        other: Array.from({ length: 20 }, () => 0),
      },
      { a: hour },
    )
    expect(kindsOf(of('a'))).toBe('vvvgvvvvvggvvvvgvvvv')
    expect(of('a').gaps.map((gap) => gap.count)).toEqual([1, 2, 1])
  })

  it('is not told when a series has too few events to show its step', () => {
    const { of } = cellsOf(
      { a: [1, undefined, 3], other: [0, 0, 0] },
      { a: hour },
    )
    expect(kindsOf(of('a'))).toBe('v.v')
  })

  it('appears when more rows are loaded and a value comes after it', () => {
    const loaded = cellsOf({ a: [1, 2, null, null], other: [0, 0, 0, 0] })
    expect(kindsOf(loaded.of('a'))).toBe('vv..')
    const more = cellsOf({ a: [1, 2, null, null, 5], other: [0, 0, 0, 0, 0] })
    expect(kindsOf(more.of('a'))).toBe('vvggv')
  })
})

describe('a run of values with the same flag', () => {
  it('is one run until another mark, a value without one or a gap', () => {
    const { of } = cellsOf({
      a: [
        unreliable(1),
        unreliable(2),
        doubtful(3),
        4,
        unreliable(5),
        null,
        unreliable(7),
        8,
      ],
    })
    expect(of('a').runs).toEqual([
      { kind: 'unreliable', start: 0, end: 1, count: 2 },
      { kind: 'doubtful', start: 2, end: 2, count: 1 },
      { kind: 'unreliable', start: 4, end: 4, count: 1 },
      { kind: 'unreliable', start: 6, end: 6, count: 1 },
    ])
    expect(Array.from(of('a').runOfRow)).toEqual([0, 0, 1, -1, 2, -1, 3, -1])
    expect(of('a').hasShapes).toBe(true)
    expect(of('a').allFlagged).toBeUndefined()
  })

  it('goes on over times the series has nothing for', () => {
    const { of } = cellsOf(
      {
        slow: [
          unreliable(1),
          undefined,
          undefined,
          unreliable(2),
          undefined,
          undefined,
          unreliable(3),
        ],
        fast: [0, 0, 0, 0, 0, 0, 0],
      },
      { slow: 3 * hour },
    )
    expect(of('slow').runs).toEqual([
      { kind: 'unreliable', start: 0, end: 6, count: 3 },
    ])
    expect(Array.from(of('slow').runOfRow)).toEqual([0, 0, 0, 0, 0, 0, 0])
    expect(getRunPosition(of('slow'), of('slow').runs[0], 0)).toBe(1)
    expect(getRunPosition(of('slow'), of('slow').runs[0], 3)).toBe(2)
    expect(getRunPosition(of('slow'), of('slow').runs[0], 6)).toBe(3)
  })

  it('does not include the flag of a time without a value', () => {
    const { of } = cellsOf({
      a: [unreliable(1), unreliable(2), completed, completed],
    })
    expect(of('a').runs).toEqual([
      { kind: 'unreliable', start: 0, end: 1, count: 2 },
    ])
    expect(kindsOf(of('a'))).toBe('vv..')
  })

  it('tells when every value has the same mark', () => {
    const { of } = cellsOf({
      all: [unreliable(1), unreliable(2), null, unreliable(4), completed],
      nearly: [unreliable(1), unreliable(2), unreliable(3), 4],
      mixed: [unreliable(1), doubtful(2)],
      one: [doubtful(1)],
      plain: [1, 2, 3],
    })
    expect(of('all').allFlagged).toBe('unreliable')
    expect(of('all').runs).toHaveLength(2)
    expect(of('nearly').allFlagged).toBeUndefined()
    expect(of('mixed').allFlagged).toBeUndefined()
    expect(of('one').allFlagged).toBeUndefined()
    expect(of('plain').allFlagged).toBeUndefined()
    expect(of('plain').hasShapes).toBe(false)
  })

  it('keeps the dot of an accumulation reset out of the runs', () => {
    const reset = {
      y: 0,
      flagQuality: 'RELIABLE',
      flagEdit: 'Accumulation Reset',
    } as const
    const { of } = cellsOf({ a: [1, reset, 3] })
    expect(of('a').runs).toEqual([])
    expect(of('a').hasShapes).toBe(true)
  })

  it('has its shape on the first cell that is shown and the first in view', () => {
    const run = { kind: 'unreliable', start: 4, end: 9, count: 6 } as const
    // Earliest first: the run starts at row 4
    expect(hasRunShape(run, 4, false, 0)).toBe(true)
    expect(hasRunShape(run, 5, false, 0)).toBe(false)
    expect(hasRunShape(run, 9, false, 0)).toBe(false)
    // Scrolled until row 6 is the first in view
    expect(hasRunShape(run, 6, false, 6)).toBe(true)
    expect(hasRunShape(run, 7, false, 6)).toBe(false)
    // Latest first: the run is shown from row 9 down to row 4
    expect(hasRunShape(run, 9, true, 20)).toBe(true)
    expect(hasRunShape(run, 4, true, 20)).toBe(false)
    expect(hasRunShape(run, 7, true, 7)).toBe(true)
  })
})

describe('what an event tells besides its value', () => {
  it('tells whether a series has a user', () => {
    const { of } = cellsOf({
      edited: [1, { y: null, user: 'someone' }],
      plain: [1, { y: 2, user: ' ' }],
    })
    expect(of('edited').hasUsers).toBe(true)
    expect(of('plain').hasUsers).toBe(false)
  })
})

describe('getSeriesRange', () => {
  const all = { before: false, after: false }
  const series = {
    hindcast: [1, 2, 3, completed, completed, completed],
    forecast: [undefined, undefined, undefined, 4, 5, 6],
    whole: [1, 2, 3, 4, 5, 6],
    middle: [undefined, 2, 3, 4, null, null],
    empty: [],
  }

  it('tells where a series starts later or stops earlier than the table', () => {
    const { rows, of } = cellsOf(series)
    expect(getSeriesRange(of('hindcast'), rows, all)).toEqual({
      isEmpty: false,
      to: start + 2 * hour,
    })
    expect(getSeriesRange(of('forecast'), rows, all)).toEqual({
      isEmpty: false,
      from: start + 3 * hour,
    })
    expect(getSeriesRange(of('middle'), rows, all)).toEqual({
      isEmpty: false,
      from: start + hour,
      to: start + 3 * hour,
    })
  })

  it('says nothing of a series that starts and stops with the table', () => {
    const { rows, of } = cellsOf(series)
    expect(getSeriesRange(of('whole'), rows, all)).toEqual({ isEmpty: false })
  })

  it('says nothing when all series start and stop together, without a T0', () => {
    const { rows, table } = cellsOf({ a: [1, 2, 3], b: [4, null, 6] })
    for (const cells of table.series.values()) {
      expect(getSeriesRange(cells, rows, all)).toEqual({ isEmpty: false })
    }
  })

  it('tells that a series has no values', () => {
    const { rows, of } = cellsOf(series)
    expect(getSeriesRange(of('empty'), rows, all)).toEqual({ isEmpty: true })
  })

  it('says nothing of a side where more rows can be loaded', () => {
    const { rows, of } = cellsOf(series)
    expect(
      getSeriesRange(of('middle'), rows, { before: true, after: false }),
    ).toEqual({ isEmpty: false, to: start + 3 * hour })
    expect(
      getSeriesRange(of('middle'), rows, { before: false, after: true }),
    ).toEqual({ isEmpty: false, from: start + hour })
    expect(
      getSeriesRange(of('empty'), rows, { before: false, after: true }),
    ).toEqual({ isEmpty: false })
  })

  it('says nothing without rows or without the series', () => {
    expect(getSeriesRange(undefined, [], all)).toEqual({ isEmpty: false })
    const { of } = cellsOf({ a: [] })
    expect(getSeriesRange(of('a'), [], all)).toEqual({ isEmpty: false })
  })
})

describe('CellKind', () => {
  it('has blank as the kind of a cell nothing is known of', () => {
    expect(new Uint8Array(1)[0]).toBe(CellKind.Blank)
  })
})
