import { describe, expect, it } from 'vitest'
import {
  findLastValueRowIndex,
  findNearestRowIndex,
  findRowIndexFrom,
  getOpeningRow,
  getSingleT0,
  getTimeLinePosition,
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
