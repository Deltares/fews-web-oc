import { describe, expect, it } from 'vite-plus/test'
import { findNearestDateIndex } from '@/lib/utils/dates'

const at = (time: string) => new Date(`2026-12-25T${time}:00Z`)

describe('findNearestDateIndex', () => {
  const dates = ['02:00', '03:00', '04:00'].map(at)

  it.each([
    ['01:00', 0],
    ['03:00', 1],
    ['03:20', 1],
    ['03:40', 2],
    ['05:00', 2],
  ])('finds the date nearest to %s', (time, index) => {
    expect(findNearestDateIndex(dates, at(time))).toBe(index)
  })

  it('takes the earlier one of two dates that are equally near', () => {
    expect(findNearestDateIndex(dates, at('03:30'))).toBe(1)
  })

  it('finds nothing without dates', () => {
    expect(findNearestDateIndex([], at('03:00'))).toBe(-1)
  })
})
