import { describe, expect, it } from 'vitest'
import { scrollForRow, visibleRows } from './virtualWindow'

describe('visibleRows', () => {
  it('clamps start to 0 and end to count', () => {
    expect(visibleRows(0, 200, 3, 32)).toEqual({ start: 0, end: 3 })
    expect(visibleRows(0, 200, 0, 32)).toEqual({ start: 0, end: 0 })
  })

  it('computes a scrolled window with overscan', () => {
    // scrollTop 320 = row 10, height 160 = 5 rows (10..15), overscan 2 -> 8..17
    expect(visibleRows(320, 160, 1000, 32, 2)).toEqual({ start: 8, end: 17 })
  })

  it('clamps end at total count near the bottom', () => {
    expect(visibleRows(3100, 160, 100, 32, 4)).toEqual({ start: 91, end: 100 })
  })

  it('clamps stale scrollTop when filtering shrinks the list', () => {
    expect(visibleRows(9600, 256, 1, 32, 4)).toEqual({ start: 0, end: 1 })
    expect(visibleRows(9600, 256, 3, 32, 4)).toEqual({ start: 0, end: 3 })
  })
})

describe('scrollForRow', () => {
  it('keeps scrollTop unchanged when the row is already visible', () => {
    expect(scrollForRow(5, 128, 160, 32)).toBe(128)
  })

  it('scrolls up when the row is above the viewport', () => {
    expect(scrollForRow(2, 160, 160, 32)).toBe(64)
  })

  it('scrolls down when the row is below the viewport', () => {
    // Row 10 occupies 320..352; with height 160 -> 352 - 160 = 192
    expect(scrollForRow(10, 0, 160, 32)).toBe(192)
  })
})
