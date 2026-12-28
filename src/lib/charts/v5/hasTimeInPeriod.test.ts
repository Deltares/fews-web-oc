import { describe, expect, it } from 'vite-plus/test'
import { hasTimeInPeriod } from './hasTimeInPeriod'

describe('hasTimeInPeriod', () => {
  it('is true for a time within the period, including its bounds', () => {
    expect(hasTimeInPeriod([5], [0, 10])).toBe(true)
    expect(hasTimeInPeriod([0], [0, 10])).toBe(true)
    expect(hasTimeInPeriod([20, 10], [0, 10])).toBe(true)
  })

  it('is false without a time in the period', () => {
    expect(hasTimeInPeriod([], [0, 10])).toBe(false)
    expect(hasTimeInPeriod([-1, 11], [0, 10])).toBe(false)
  })

  it('counts every time when the period is not known', () => {
    expect(hasTimeInPeriod([5], [Number.NaN, Number.NaN])).toBe(true)
    expect(hasTimeInPeriod([], [Number.NaN, Number.NaN])).toBe(false)
  })
})
