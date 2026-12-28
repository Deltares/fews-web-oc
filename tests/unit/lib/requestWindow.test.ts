import { describe, expect, it } from 'vite-plus/test'
import { getRequestWindow } from '@/lib/TimeControl/requestWindow'
import { clipPeriod, clipSeries } from '@/lib/timeseries/shownPeriod'
import { Series } from '@/lib/timeseries/timeSeries'
import { SeriesUrlRequest } from '@/lib/timeseries/timeSeriesResource'

const MINUTE = 60_000
const now = new Date('2026-10-29T12:00:00.000Z')
const at = (minutes: number) => new Date(now.getTime() + minutes * MINUTE)

/** The minutes at which a window that moves each minute asks another one */
function getMoves(length: number, minutes: number, ahead = 0) {
  const windowAt = (minute: number) => ({
    startTime: at(minute - length),
    endTime: at(minute + ahead),
  })
  let request = getRequestWindow(windowAt(0), now)
  const moves: number[] = []
  for (let minute = 1; minute <= minutes; minute++) {
    const shown = windowAt(minute)
    const next = getRequestWindow(shown, at(minute), request)
    if (next !== request) moves.push(minute)
    request = next
    // Never an empty strip at a side
    expect(request.startTime! <= shown.startTime).toBe(true)
    expect(request.endTime! >= shown.endTime).toBe(true)
  }
  return moves
}

describe('getRequestWindow', () => {
  it.each([
    ['2 hours', 120, 30, [6, 12, 18, 24, 30]],
    ['a week', 7 * 1440, 240, [101, 202]],
    ['a year', 365 * 1440, 1440, []],
  ])('of %s moves by a clear part', (_, length, minutes, moves) => {
    expect(getMoves(length, minutes)).toEqual(moves)
  })

  it('has room at the end, also of a period that looks ahead', () => {
    expect(getMoves(120, 30, 60)).toEqual([6, 12, 18, 24, 30])
    const request = getRequestWindow({ startTime: at(-120), endTime: now }, now)
    expect(request).toEqual({ startTime: at(-121), endTime: at(5) })
  })

  it('leaves an open side to the display', () => {
    const request = getRequestWindow({ startTime: at(-120) }, now)
    expect(request.endTime).toBeUndefined()
    expect(getRequestWindow({ startTime: at(-115) }, at(5), request)).toBe(
      request,
    )
    expect(getRequestWindow({ startTime: at(-110) }, at(10), request)).toEqual({
      startTime: at(-111),
      endTime: undefined,
    })
    expect(getRequestWindow({ endTime: at(1) }, at(1), request)).not.toBe(
      request,
    )
  })

  it('follows a jump of the FEWS time', () => {
    const shown = { startTime: at(-120), endTime: now }
    const request = getRequestWindow(shown, now)
    const back = { startTime: at(-180), endTime: at(-60) }
    expect(getRequestWindow(back, at(-60), request).startTime).toEqual(at(-181))
    const ahead = { startTime: at(1000), endTime: at(1120) }
    expect(getRequestWindow(ahead, at(1120), request).endTime).toEqual(at(1125))
    // A clock that is set back by seconds is no jump
    const seconds = { startTime: at(-120.2), endTime: at(-0.2) }
    expect(getRequestWindow(seconds, at(-0.2), request)).toBe(request)
  })
})

describe('clipSeries', () => {
  const create = (minutes: number[]) => {
    const series = new Series(new SeriesUrlRequest('fews-pi', 'made-up'))
    series.data = minutes.map((minute) => ({ x: at(minute), y: 1, flag: '0' }))
    return series
  }
  const times = (series: Series) => series.data?.map(({ x }) => x)

  it('leaves out what is not shown, and keeps the original', () => {
    const series = create([-3, -2, -1, 0, 1])
    const clipped = clipSeries(series, { startTime: at(-2), endTime: now })
    expect(times(clipped)).toEqual([at(-2), at(-1), now])
    expect(clipped.id).toBe(series.id)
    expect(series.data).toHaveLength(5)
    expect(times(clipSeries(series, { startTime: at(5) }))).toEqual([])
  })

  it('gives the same object when all is shown', () => {
    const series = create([-1, 0])
    expect(clipSeries(series, { startTime: at(-1) })).toBe(series)
    expect(clipSeries(series, {})).toBe(series)
  })

  it('leaves out a profile of a time that is not shown', () => {
    const profile = create([0])
    profile.data = [{ x: 1.5, y: 2, flag: '0' }]
    profile.domains = []
    profile.profileTime = at(0)
    expect(clipSeries(profile, { startTime: at(-9), endTime: at(0) })).toBe(
      profile,
    )
    const clipped = clipSeries(profile, { endTime: at(-1) })
    expect(clipped.data).toEqual([])
    expect(clipped.profileTime).toBeUndefined()
  })

  it('clips a period', () => {
    expect(clipPeriod([at(0), at(9)], { endTime: at(4) })).toEqual([
      at(0),
      at(4),
    ])
    expect(clipPeriod([at(0), at(9)])).toEqual([at(0), at(9)])
    expect(clipPeriod([at(0), at(9)], { startTime: at(2) })[0]).toEqual(at(2))
  })
})
