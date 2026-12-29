import { describe, expect, it } from 'vite-plus/test'
import type { SeriesData } from '@/lib/timeseries/types/SeriesData'
import { scanLevel } from './levelPassages'

/** A value per hour; null is a missing one */
const toData = (values: (number | null)[]): SeriesData[] =>
  values.map((y, hour) => ({ x: new Date(hour), y, flag: '0' }) as SeriesData)

const scan = (values: (number | null)[], level = 5) =>
  scanLevel(toData(values), level)

describe('scanLevel', () => {
  it('starts at the first value above, not between two values', () => {
    expect(scan([1, 2, 6, 9, 7, 3])).toEqual({
      passages: 1,
      start: 2,
      end: 4,
      lastStart: 2,
      startsAbove: false,
      endsAbove: false,
      max: 9,
      maxTime: 3,
      min: 1,
      endsAtMax: false,
      isBelow: false,
      hasGaps: false,
      first: 0,
      last: 5,
      longestStep: 1,
    })
  })

  it('knows no start or end when the first or last value is above', () => {
    expect(scan([6, 7, 8])).toMatchObject({
      startsAbove: true,
      endsAbove: true,
      passages: 1,
      start: 0,
      end: 2,
    })
    expect(scan([6])).toMatchObject({ startsAbove: true, endsAbove: true })
  })

  it('counts each time above, with the start and end of the first', () => {
    expect(scan([1, 6, 1, 9, 9, 1, 7])).toMatchObject({
      passages: 3,
      start: 1,
      end: 1,
      max: 9,
      maxTime: 3,
      endsAbove: true,
    })
  })

  it('says of missing values in between that they are missing', () => {
    expect(scan([1, 6, null, 7, 1])).toMatchObject({
      passages: 1,
      start: 1,
      end: 3,
      hasGaps: true,
    })
    expect(scan([1, null, 6])).toMatchObject({ start: 2, hasGaps: true })
    // Only at the ends: the series is shorter
    expect(scan([null, 1, 2, null])).toMatchObject({
      hasGaps: false,
      isBelow: true,
      first: 1,
      last: 2,
    })
  })

  it('does not count an unreliable value, as the chart does not draw it', () => {
    const data = toData([1, 9, 2])
    data[1].flag = '6'
    expect(scanLevel(data, 5)).toMatchObject({
      passages: 0,
      max: 2,
      hasGaps: true,
    })
  })

  it('is neither above nor below with a value equal to the level', () => {
    expect(scan([1, 5, 2])).toMatchObject({ passages: 0, isBelow: false })
    expect(scan([1, 4.99, 2])).toMatchObject({ passages: 0, isBelow: true })
  })

  it('says nothing without values', () => {
    expect(scan([])).toBeUndefined()
    expect(scan([null, null])).toBeUndefined()
  })

  it('works a level out once for the same values', () => {
    const data = toData([1, 6])
    expect(scanLevel(data, 5)).toBe(scanLevel(data, 5))
    expect(scanLevel(data, 7)?.passages).toBe(0)
  })
})
