import { describe, expect, it } from 'vite-plus/test'
import {
  getDrawingStatus,
  getDrawingTime,
  getOutsideTime,
  LATEST_TIME,
} from '@/lib/ssd/drawingStatus'

const at = (hour: number) => new Date(Date.UTC(2026, 11, 29, hour))
const src = (time: string) =>
  `https://example.test/ssd?request=GetDisplay&ssd=a&time=${time}`
const eighteen = src('2026-12-29T18:00:00Z')
const nineteen = src('2026-12-29T19:00:00Z')
const latest = src(LATEST_TIME)
const drawn = (drawnSrc: string) => ({ src: drawnSrc, loadedAt: at(20) })

describe('the time of a drawing', () => {
  it('comes from its address', () => {
    expect(getDrawingTime(eighteen)).toEqual(at(18))
    expect(getDrawingTime(latest)).toBeUndefined()
    expect(getDrawingTime('/ssd?ssd=a')).toBeUndefined()
  })
})

describe('a time outside the dates', () => {
  const dates = [at(10), at(11)]

  it('is before the first or after the last one', () => {
    expect(getOutsideTime(at(9), dates)).toEqual(at(9))
    expect(getOutsideTime(at(12), dates)).toEqual(at(12))
    expect(getOutsideTime(at(10), dates)).toBeUndefined()
    expect(getOutsideTime(at(11), dates)).toBeUndefined()
  })

  it('is not the only date there is', () => {
    expect(getOutsideTime(at(10), [at(10)])).toBeUndefined()
    expect(getOutsideTime(at(11), [at(10)])).toEqual(at(11))
  })

  it('does not exist without dates or a valid time', () => {
    expect(getOutsideTime(at(9), [])).toBeUndefined()
    expect(getOutsideTime(undefined, dates)).toBeUndefined()
    expect(getOutsideTime(new Date(Number.NaN), dates)).toBeUndefined()
  })
})

describe('the status of a drawing', () => {
  const calm = { hasListFailed: false, isLoading: false, isOld: false }

  it('is nothing for the wanted drawing, and while it loads', () => {
    const state = { wanted: eighteen, ...calm }
    expect(getDrawingStatus(state)).toBeUndefined()
    expect(
      getDrawingStatus({ ...state, drawn: drawn(eighteen) }),
    ).toBeUndefined()
    expect(
      getDrawingStatus({ ...state, drawn: drawn(nineteen) }),
    ).toBeUndefined()
  })

  it('says what failed and what is really drawn', () => {
    expect(
      getDrawingStatus({
        wanted: nineteen,
        failed: nineteen,
        drawn: drawn(eighteen),
        ...calm,
      }),
    ).toEqual({
      kind: 'failed',
      time: at(19),
      shown: { time: at(18), loadedAt: at(20) },
      canRetry: true,
    })
  })

  it('has no retry while another time loads', () => {
    const state = { ...calm, wanted: latest, failed: nineteen, isLoading: true }
    expect(
      getDrawingStatus({ ...state, drawn: drawn(eighteen) }),
    ).toMatchObject({ kind: 'failed', time: at(19), canRetry: false })
    // Without a drawing that would say the same of the time that loads
    expect(getDrawingStatus(state)).toBeUndefined()
  })

  it('says that a drawing is old until the next one is there', () => {
    const state = { ...calm, wanted: latest, drawn: drawn(latest) }
    const old = { kind: 'old', loadedAt: at(20) }
    expect(getDrawingStatus({ ...state, isOld: true })).toEqual(old)
    expect(
      getDrawingStatus({ ...state, isOld: true, wanted: eighteen }),
    ).toEqual(old)
  })

  it('has no former drawing when there is none', () => {
    expect(
      getDrawingStatus({ wanted: nineteen, failed: nineteen, ...calm }),
    ).toEqual({
      kind: 'failed',
      time: at(19),
      shown: undefined,
      canRetry: true,
    })
  })

  it('forgets the failure of another time at what is drawn', () => {
    expect(
      getDrawingStatus({
        wanted: eighteen,
        failed: nineteen,
        drawn: drawn(eighteen),
        ...calm,
      }),
    ).toBeUndefined()
  })

  it('says since when a drawing is not refreshed', () => {
    expect(
      getDrawingStatus({
        wanted: latest,
        failed: latest,
        drawn: drawn(latest),
        ...calm,
        hasListFailed: true,
      }),
    ).toEqual({ kind: 'notRefreshed', loadedAt: at(20) })
  })

  it('says that the list failed', () => {
    const state = { drawn: drawn(latest), ...calm, hasListFailed: true }
    expect(getDrawingStatus({ ...state, wanted: latest })).toEqual({
      kind: 'listFailed',
      isLatestShown: true,
    })
    expect(getDrawingStatus({ ...state, wanted: eighteen })).toEqual({
      kind: 'listFailed',
      isLatestShown: false,
    })
  })

  it('says that the time is outside, once the latest is really drawn', () => {
    const state = { wanted: latest, outsideTime: at(23), ...calm }
    expect(
      getDrawingStatus({ ...state, drawn: drawn(eighteen) }),
    ).toBeUndefined()
    expect(getDrawingStatus({ ...state, drawn: drawn(latest) })).toEqual({
      kind: 'outside',
      time: at(23),
    })
  })
})
