import { describe, expect, it } from 'vite-plus/test'
import {
  isSameTimeRange,
  limitZoom,
  overlapsTimeRange,
} from '@/lib/charts/zoom'

const period: [Date, Date] = [
  new Date('2026-11-10T00:00:00Z'),
  new Date('2026-11-17T00:00:00Z'),
]
const zoomed: [Date, Date] = [
  new Date('2026-11-12T00:00:00Z'),
  new Date('2026-11-13T00:00:00Z'),
]

describe('isSameTimeRange', () => {
  it('compares dates and epoch milliseconds within a millisecond', () => {
    expect(
      isSameTimeRange(period, [period[0].getTime() + 0.5, period[1].getTime()]),
    ).toBe(true)
    expect(isSameTimeRange(period, zoomed)).toBe(false)
  })

  it('treats missing, incomplete or invalid ranges as different', () => {
    expect(isSameTimeRange(undefined, period)).toBe(false)
    expect(isSameTimeRange([period[0]], [period[0]])).toBe(false)
    expect(isSameTimeRange([new Date(Number.NaN), period[1]], period)).toBe(
      false,
    )
  })
})

describe('limitZoom', () => {
  const DAY = 86_400_000
  const range = (start: number, end: number): [Date, Date] => [
    new Date(start * DAY),
    new Date(end * DAY),
  ]
  const week = range(0, 7)
  const length = ([start, end]: [Date, Date]) =>
    (end.getTime() - start.getTime()) / DAY

  /** Zooms around a place, as a finger and a mouse wheel do */
  function zoomOut(from: [Date, Date], around: number, factor: number) {
    const place = around * DAY
    return from.map(
      (side) => new Date(place + (side.getTime() - place) * factor),
    ) as [Date, Date]
  }

  it('leaves a zoom within the limits as it is', () => {
    const next = range(-100, 200)
    expect(limitZoom(next, { from: week, period: week })).toBe(next)
    expect(limitZoom(week, { from: undefined, period: undefined })).toBe(week)
  })

  it('zooms out to a year, or to ten long periods', () => {
    const from = { from: week, period: week }
    expect(length(limitZoom(range(-3000, 5000), from))).toBeCloseTo(365, 4)
    const years = range(0, 1000)
    expect(
      length(limitZoom(range(-90_000, 90_000), { from: years, period: years })),
    ).toBeCloseTo(10_000, 4)
  })

  it('keeps the place that is zoomed around, and stays put at the limit', () => {
    let shown = week
    // On day 2, so more days are added after it than before
    for (let step = 0; step < 20; step++) {
      shown = limitZoom(zoomOut(shown, 2, 8), { from: shown, period: week })
    }
    const share = 2 / 7
    expect(shown[0].getTime() / DAY).toBeCloseTo(2 - share * 365, 3)
    expect(length(shown)).toBeCloseTo(365, 4)

    const atLimit = shown
    for (let step = 0; step < 20; step++) {
      shown = limitZoom(zoomOut(shown, 300, 1.2), { from: shown, period: week })
    }
    expect(isSameTimeRange(shown, atLimit)).toBe(true)
  })

  it('can move at the limit, and zoom in again', () => {
    const year = range(0, 365)
    const limits = { from: year, period: week }
    const moved: [Date, Date] = [
      new Date(10 * DAY + 1),
      new Date(375 * DAY + 2),
    ]
    expect(limitZoom(moved, limits)).toBe(moved)
    const closer = range(10, 300)
    expect(limitZoom(closer, limits)).toBe(closer)
  })

  it('never cuts what is already shown', () => {
    const years = range(0, 3000)
    const closer = range(0, 2000)
    expect(limitZoom(closer, { from: years, period: week })).toBe(closer)
    expect(limitZoom(range(-10, 3010), { from: years, period: week })).toEqual(
      years,
    )
  })

  it('can show the whole overview', () => {
    const overview = range(-700, 60)
    expect(limitZoom(overview, { from: week, period: week, overview })).toBe(
      overview,
    )
  })

  it('zooms in to a minute', () => {
    const minute = 1 / 24 / 60
    const next = limitZoom(range(3, 3 + minute / 60), {
      from: week,
      period: week,
    })
    expect(length(next)).toBeCloseTo(minute, 7)
    expect(next[0].getTime()).toBeLessThanOrEqual(3 * DAY)
    expect(next[1].getTime()).toBeGreaterThanOrEqual(3 * DAY)
    expect(
      isSameTimeRange(
        limitZoom(range(3, 3 + minute / 60), { from: next, period: week }),
        next,
      ),
    ).toBe(true)
  })
})

describe('overlapsTimeRange', () => {
  it('overlaps a range inside or partially inside another range', () => {
    expect(overlapsTimeRange(zoomed, period)).toBe(true)
    expect(
      overlapsTimeRange(
        [new Date('2026-11-01T00:00:00Z'), new Date('2026-11-11T00:00:00Z')],
        period,
      ),
    ).toBe(true)
    expect(overlapsTimeRange([2, 3], [1, 5])).toBe(true)
  })

  it('does not overlap a range outside or adjacent to another range', () => {
    expect(
      overlapsTimeRange(
        [new Date('2026-12-01T00:00:00Z'), new Date('2026-12-08T00:00:00Z')],
        period,
      ),
    ).toBe(false)
    expect(
      overlapsTimeRange([period[1], new Date('2026-12-01T00:00:00Z')], period),
    ).toBe(false)
  })

  it('does not overlap a missing range', () => {
    expect(overlapsTimeRange(undefined, period)).toBe(false)
    expect(overlapsTimeRange(zoomed, undefined)).toBe(false)
  })
})
