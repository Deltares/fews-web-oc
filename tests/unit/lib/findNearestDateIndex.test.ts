import { describe, expect, it } from 'vitest'
import { findNearestDateIndex } from '@/lib/utils/dates'

const at = (hour: number, minute = 0) =>
  new Date(Date.UTC(2026, 11, 25, hour, minute))
const dates = [at(0), at(6), at(12), at(18)]

describe('findNearestDateIndex', () => {
  it('finds the date itself, or the nearest one', () => {
    expect(findNearestDateIndex(dates, at(12))).toBe(2)
    expect(findNearestDateIndex(dates, at(8))).toBe(1)
    expect(findNearestDateIndex(dates, at(10))).toBe(2)
  })

  it('takes the earlier of two dates that are equally near', () => {
    expect(findNearestDateIndex(dates, at(9))).toBe(1)
  })

  it('takes the first or last date for a time out of range', () => {
    expect(findNearestDateIndex(dates, new Date('2026-12-20T00:00:00Z'))).toBe(
      0,
    )
    expect(findNearestDateIndex(dates, new Date('2026-12-30T00:00:00Z'))).toBe(
      3,
    )
  })

  it('is -1 without dates or without a valid time', () => {
    expect(findNearestDateIndex([], at(8))).toBe(-1)
    expect(findNearestDateIndex(dates, new Date('nonsense'))).toBe(-1)
  })

  it('takes the nearest step at every place in a long list', () => {
    const hourly = Array.from({ length: 150 }, (_, hour) => at(hour))
    for (let hour = 0; hour < 149; hour++) {
      expect(findNearestDateIndex(hourly, at(hour, 28))).toBe(hour)
      expect(findNearestDateIndex(hourly, at(hour, 30))).toBe(hour)
      expect(findNearestDateIndex(hourly, at(hour, 32))).toBe(hour + 1)
    }
  })
})
