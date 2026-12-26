import { describe, expect, it } from 'vitest'
import {
  getLoopRange,
  getRunStartPosition,
  getStepPosition,
  placeRailLabels,
} from '@/lib/time/rail'
import { formatDuration } from '@/lib/time/duration'

const hour = (value: number) => new Date(Date.UTC(2026, 0, 1, value))
const hours = (count: number) =>
  Array.from({ length: count }, (_, index) => hour(index))

describe('the part that plays by itself', () => {
  it('is the last steps of an observation', () => {
    expect(getLoopRange(hours(48), hour(60))).toEqual({ start: 24, end: 47 })
    expect(getLoopRange(hours(10), hour(9))).toEqual({ start: 0, end: 9 })
  })

  it('is from now on for a forecast', () => {
    expect(getLoopRange(hours(48), hour(10))).toEqual({ start: 10, end: 47 })
  })

  it('takes one step ahead of now for an observation', () => {
    expect(getLoopRange(hours(48), hour(46))).toEqual({ start: 24, end: 47 })
  })

  it('needs two dates', () => {
    expect(getLoopRange(hours(1), hour(0))).toBeUndefined()
  })
})

describe('the place of a time on the rail', () => {
  const uneven = [hour(0), hour(1), hour(5)]

  it('is by step, not by time', () => {
    expect(getStepPosition(uneven, hour(3))).toBe(1.5)
    expect(getStepPosition(uneven, hour(5))).toBe(2)
  })

  it('is unknown outside the dates', () => {
    expect(getStepPosition(uneven, hour(6))).toBeUndefined()
    expect(getStepPosition([hour(2)], hour(1))).toBeUndefined()
  })

  it('draws a run that starts a step before the first date at that date', () => {
    const forecast = [hour(1), hour(2), hour(3)]
    expect(getRunStartPosition(forecast, hour(0))).toBe(0)
    expect(getRunStartPosition(forecast, hour(-1))).toBeUndefined()
    expect(getRunStartPosition(forecast, hour(2))).toBe(1)
  })
})

it('places the labels that fit, the first ones first', () => {
  const placed = placeRailLabels(
    [
      { id: 'now', lefts: [10], width: 20 },
      { id: 'run', lefts: [15, 40], width: 20 },
      { id: 'loop', lefts: [20, 90], width: 20 },
    ],
    100,
  )
  expect(placed).toEqual({ now: 10, run: 40 })
})

it('writes a length of time in one unit', () => {
  expect(formatDuration(22.9 * 60_000)).toBe('22 min')
  expect(formatDuration(16.5 * 3_600_000)).toBe('16 h')
  expect(formatDuration(72 * 3_600_000)).toBe('3 d')
})
