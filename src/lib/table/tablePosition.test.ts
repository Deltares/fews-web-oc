import { describe, expect, it } from 'vite-plus/test'
import {
  findLastValueRowIndex,
  findNearestRowIndex,
  findRowIndexAt,
  findRowIndexFrom,
  getOpeningRow,
  getScrollShift,
  getShownScroll,
  getSingleT0,
  getTimeLinePlacement,
  getTimeLinePosition,
  isOtherTable,
  isTimeInRows,
} from './tablePosition'
import type { TableData } from './tableData'

const times = [100, 200, 300, 400]

describe('findRowIndexFrom', () => {
  it('gives the first row at or after the time', () => {
    expect(findRowIndexFrom(times, 50)).toBe(0)
    expect(findRowIndexFrom(times, 100)).toBe(0)
    expect(findRowIndexFrom(times, 101)).toBe(1)
    expect(findRowIndexFrom(times, 300)).toBe(2)
    expect(findRowIndexFrom(times, 401)).toBe(4)
    expect(findRowIndexFrom([], 1)).toBe(0)
  })
})

describe('isTimeInRows', () => {
  it('includes the first and the last row', () => {
    expect(isTimeInRows(times, 100)).toBe(true)
    expect(isTimeInRows(times, 400)).toBe(true)
    expect(isTimeInRows(times, 99)).toBe(false)
    expect(isTimeInRows(times, 401)).toBe(false)
    expect(isTimeInRows([], 100)).toBe(false)
  })
})

describe('findRowIndexAt', () => {
  // Every ten, with nothing between 30 and 90
  const rows = [0, 10, 20, 30, 90, 100, 110]

  it('takes the nearest row within half a step, at a tie the earlier', () => {
    expect(findRowIndexAt(rows, 20)).toBe(2)
    expect(findRowIndexAt(rows, 14)).toBe(1)
    expect(findRowIndexAt(rows, 15)).toBe(1)
    expect(findRowIndexAt(rows, 16)).toBe(2)
  })

  it('takes no row for a time in a gap', () => {
    expect(findRowIndexAt(rows, 35)).toBe(3)
    expect(findRowIndexAt(rows, 36)).toBe(-1)
    expect(findRowIndexAt(rows, 60)).toBe(-1)
    expect(findRowIndexAt(rows, 85)).toBe(4)
  })

  it('takes no row for a time well outside the rows', () => {
    expect(findRowIndexAt(rows, -5)).toBe(0)
    expect(findRowIndexAt(rows, -6)).toBe(-1)
    expect(findRowIndexAt(rows, 9000)).toBe(-1)
  })

  it('takes a single row for its own time only', () => {
    expect(findRowIndexAt([5], 5)).toBe(0)
    expect(findRowIndexAt([5], 6)).toBe(-1)
    expect(findRowIndexAt([], 5)).toBe(-1)
  })
})

describe('findNearestRowIndex', () => {
  it('gives the nearest row, the earlier one of two', () => {
    expect(findNearestRowIndex(times, 240)).toBe(1)
    expect(findNearestRowIndex(times, 250)).toBe(1)
    expect(findNearestRowIndex(times, 251)).toBe(2)
    expect(findNearestRowIndex(times, 300)).toBe(2)
  })

  it('gives the first or last row for a time outside the rows', () => {
    expect(findNearestRowIndex(times, -5)).toBe(0)
    expect(findNearestRowIndex(times, 9000)).toBe(3)
    expect(findNearestRowIndex([], 1)).toBe(-1)
  })
})

describe('findLastValueRowIndex', () => {
  const rows: TableData[] = [
    { date: new Date(100), a: { y: 1 }, b: { y: null } },
    { date: new Date(200), a: { y: null }, b: { y: 0 } },
    { date: new Date(300), a: { y: null }, b: { y: null } },
    { date: new Date(400), a: { y: null } },
  ]

  it('gives the last row with a value in any series', () => {
    expect(findLastValueRowIndex(rows, ['a', 'b'])).toBe(1)
    expect(findLastValueRowIndex(rows, ['a'])).toBe(0)
  })

  it('gives -1 without values', () => {
    expect(findLastValueRowIndex(rows.slice(2), ['a', 'b'])).toBe(-1)
    expect(findLastValueRowIndex([], ['a'])).toBe(-1)
  })
})

describe('getOpeningRow', () => {
  const base = { times, lastValueRowIndex: 1, descending: true }

  it('opens at the selected time', () => {
    expect(getOpeningRow({ ...base, selectedTime: 290, now: 110 })).toEqual({
      index: 2,
      reason: 'selected',
    })
  })

  it('opens at the nearest row for a selected time outside the rows', () => {
    expect(getOpeningRow({ ...base, selectedTime: 5000, now: 110 })).toEqual({
      index: 3,
      reason: 'selected',
    })
    expect(getOpeningRow({ ...base, selectedTime: 1 })).toEqual({
      index: 0,
      reason: 'selected',
    })
  })

  it('opens at Now without a selected time', () => {
    expect(getOpeningRow({ ...base, now: 320 })).toEqual({
      index: 2,
      reason: 'now',
    })
  })

  it('opens at the last value when Now is outside the rows', () => {
    expect(getOpeningRow({ ...base, now: 5000 })).toEqual({
      index: 1,
      reason: 'lastValue',
    })
    expect(getOpeningRow({ ...base })).toEqual({
      index: 1,
      reason: 'lastValue',
    })
  })

  it('opens at the first row that is shown when there is no value', () => {
    expect(getOpeningRow({ ...base, lastValueRowIndex: -1 })).toEqual({
      index: 3,
      reason: 'first',
    })
    expect(
      getOpeningRow({ ...base, lastValueRowIndex: -1, descending: false }),
    ).toEqual({ index: 0, reason: 'first' })
  })

  it('has no row to open at without rows', () => {
    expect(getOpeningRow({ ...base, times: [], selectedTime: 1 })).toBe(
      undefined,
    )
  })
})

describe('getTimeLinePosition', () => {
  it('puts the line before the first row at or after the time', () => {
    expect(getTimeLinePosition(times, 300, false)).toEqual({
      rowIndex: 2,
      edge: 'top',
    })
    expect(getTimeLinePosition(times, 250, false)).toEqual({
      rowIndex: 2,
      edge: 'top',
    })
  })

  it('puts the line below that row when the latest row is on top', () => {
    expect(getTimeLinePosition(times, 250, true)).toEqual({
      rowIndex: 2,
      edge: 'bottom',
    })
  })

  it('has no line for a time outside the rows or without a time', () => {
    expect(getTimeLinePosition(times, 99, false)).toBeUndefined()
    expect(getTimeLinePosition(times, 401, true)).toBeUndefined()
    expect(getTimeLinePosition(times, undefined, true)).toBeUndefined()
    expect(getTimeLinePosition([], 100, true)).toBeUndefined()
  })
})

describe('getSingleT0', () => {
  it('gives the T0 that all runs share', () => {
    expect(getSingleT0([{ t0: new Date(500) }])).toEqual(new Date(500))
    expect(getSingleT0([{ t0: new Date(500) }, { t0: new Date(500) }])).toEqual(
      new Date(500),
    )
  })

  it('gives none without runs or with several T0s', () => {
    expect(getSingleT0(undefined)).toBeUndefined()
    expect(getSingleT0([])).toBeUndefined()
    expect(
      getSingleT0([{ t0: new Date(500) }, { t0: new Date(600) }]),
    ).toBeUndefined()
    expect(getSingleT0([{ t0: new Date(Number.NaN) }])).toBeUndefined()
  })
})

describe('getTimeLinePlacement', () => {
  const times = [10, 20, 30, 40]

  it('is at the top of the first row at or after the time', () => {
    expect(getTimeLinePlacement(times, 25, false)).toEqual({
      rowIndex: 2,
      edge: 'top',
      labelSide: 'center',
    })
  })

  it('has its label below the line at the first row', () => {
    expect(getTimeLinePlacement(times, 10, false)).toEqual({
      rowIndex: 0,
      edge: 'top',
      labelSide: 'below',
    })
  })

  it('is drawn by the row under the line with the latest row on top', () => {
    // Between 30 and 20: 20 is the row under the line
    expect(getTimeLinePlacement(times, 25, true)).toEqual({
      rowIndex: 1,
      edge: 'top',
      labelSide: 'center',
    })
  })

  it('is at the bottom of the last row that is shown, label above', () => {
    expect(getTimeLinePlacement(times, 10, true)).toEqual({
      rowIndex: 0,
      edge: 'bottom',
      labelSide: 'above',
    })
  })

  it('is undefined for a time outside the rows', () => {
    expect(getTimeLinePlacement(times, 50, false)).toBeUndefined()
    expect(getTimeLinePlacement(times, undefined, true)).toBeUndefined()
  })
})

describe('isOtherTable', () => {
  it('is the same table when series are added, as ensemble members are', () => {
    expect(isOtherTable(['a', 'b'], ['a', 'b', 'c', 'd'])).toBe(false)
  })

  it('is the same table when one series stays', () => {
    expect(isOtherTable(['a', 'b'], ['b'])).toBe(false)
  })

  it('is another table when no series stays', () => {
    expect(isOtherTable(['a', 'b'], ['c', 'd'])).toBe(true)
  })

  it('is not another table before there were series', () => {
    expect(isOtherTable([], ['a'])).toBe(false)
  })
})

describe('getScrollShift', () => {
  const rows = (first: number, count: number) =>
    Array.from({ length: count }, (_, index) => first + index)

  it('is 0 when rows are added below the view', () => {
    expect(
      getScrollShift({
        previousTimes: rows(10, 20),
        times: rows(10, 30),
        scrollTop: 160,
        rowHeight: 32,
        descending: false,
      }),
    ).toBe(0)
  })

  it('follows rows that are added above the view', () => {
    expect(
      getScrollShift({
        previousTimes: rows(10, 20),
        times: rows(5, 25),
        scrollTop: 170,
        rowHeight: 32,
        descending: false,
      }),
    ).toBe(5 * 32)
  })

  it('follows newer rows on top with the latest row first', () => {
    expect(
      getScrollShift({
        previousTimes: rows(10, 20),
        times: rows(10, 23),
        scrollTop: 64,
        rowHeight: 32,
        descending: true,
      }),
    ).toBe(3 * 32)
  })

  it('goes back when rows above the view are removed', () => {
    expect(
      getScrollShift({
        previousTimes: rows(10, 20),
        times: rows(12, 18),
        scrollTop: 320,
        rowHeight: 32,
        descending: false,
      }),
    ).toBe(-2 * 32)
  })

  it('is 0 without rows', () => {
    expect(
      getScrollShift({
        previousTimes: [],
        times: rows(1, 3),
        scrollTop: 0,
        rowHeight: 32,
        descending: false,
      }),
    ).toBe(0)
  })
})

describe('getShownScroll', () => {
  const rows = (first: number, count: number) =>
    Array.from({ length: count }, (_, index) => first + index)
  const hidden = { scrollTop: 170, scrollLeft: 40, times: rows(10, 20) }

  it('is where the table stood when its rows are the same', () => {
    expect(
      getShownScroll(hidden, {
        times: rows(10, 20),
        rowHeight: 32,
        descending: false,
      }),
    ).toEqual({ scrollTop: 170, scrollLeft: 40 })
  })

  it('stands at the same row when the rows got another height meanwhile', () => {
    // Five rows and ten pixels down with rows of 32 px, now 44 px high
    expect(
      getShownScroll(
        { ...hidden, rowHeight: 32 },
        { times: rows(10, 20), rowHeight: 44, descending: false },
      ),
    ).toEqual({ scrollTop: (170 / 32) * 44, scrollLeft: 40 })
    // Also with rows that were added above the view
    expect(
      getShownScroll(
        { ...hidden, rowHeight: 32 },
        { times: rows(5, 25), rowHeight: 44, descending: false },
      ),
    ).toEqual({ scrollTop: (170 / 32) * 44 + 5 * 44, scrollLeft: 40 })
  })

  it('follows rows that were added above the view meanwhile', () => {
    expect(
      getShownScroll(hidden, {
        times: rows(5, 25),
        rowHeight: 32,
        descending: false,
      }),
    ).toEqual({ scrollTop: 170 + 5 * 32, scrollLeft: 40 })
  })

  it('follows rows that were removed above the view', () => {
    expect(
      getShownScroll(hidden, {
        times: rows(13, 17),
        rowHeight: 32,
        descending: false,
      }),
    ).toEqual({ scrollTop: 170 - 3 * 32, scrollLeft: 40 })
  })

  it('follows newer rows on top with the latest row first', () => {
    expect(
      getShownScroll(hidden, {
        times: rows(10, 23),
        rowHeight: 32,
        descending: true,
      }),
    ).toEqual({ scrollTop: 170 + 3 * 32, scrollLeft: 40 })
  })

  it('stays where it stood when the table had no rows', () => {
    expect(
      getShownScroll(
        { scrollTop: 0, scrollLeft: 0, times: [] },
        { times: rows(1, 5), rowHeight: 32, descending: false },
      ),
    ).toEqual({ scrollTop: 0, scrollLeft: 0 })
  })
})
