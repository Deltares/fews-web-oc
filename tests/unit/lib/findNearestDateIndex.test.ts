import { describe, expect, it } from 'vite-plus/test'
import { findNearestDateIndex, getStepAround } from '@/lib/utils/dates'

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

describe('getStepAround', () => {
  const step = (times: number[], time: number) =>
    getStepAround(times, time, (value) => value)

  it('is the step of regular times, also at and outside their ends', () => {
    for (const time of [-50, 0, 15, 30, 90]) {
      expect(step([0, 10, 20, 30], time)).toBe(10)
    }
  })

  it('does not count a gap itself', () => {
    expect(step([0, 10, 20, 80, 90], 50)).toBe(10)
    // A first interval that is a gap
    expect(step([0, 100, 110, 120], -5)).toBe(10)
  })

  it('takes the longer one where the step changes', () => {
    expect(step([0, 10, 20, 80, 140], 50)).toBe(60)
  })

  it('takes the only interval, and 0 without one', () => {
    expect(step([0, 10], 4)).toBe(10)
    expect(step([0], 4)).toBe(0)
    expect(step([], 4)).toBe(0)
  })
})
