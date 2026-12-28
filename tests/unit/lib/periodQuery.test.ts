import { afterEach, beforeEach, describe, expect, it } from 'vite-plus/test'
import {
  getPeriodKey,
  periodFromQuery,
  periodToQuery,
} from '@/lib/TimeControl/periodQuery'
import { setDisplayTimeZone, SYSTEM_TIME_ZONE } from '@/lib/date/timeZone'

const now = new Date('2026-10-29T12:00:00Z')
const fixed = (start: string, end: string) => ({
  interval: 'custom' as const,
  start: new Date(start),
  end: new Date(end),
})

beforeEach(() => setDisplayTimeZone('Europe/Amsterdam'))
afterEach(() => setDisplayTimeZone(SYSTEM_TIME_ZONE))

describe('a moving period', () => {
  it.each([
    [{ start: { week: -1 }, end: { week: 0 } }, '-P1W/PT0S'],
    [{ start: { days: -1 }, end: { days: 2 } }, '-P1D/P2D'],
    [{ start: { hours: -6 }, end: { minutes: -30 } }, '-PT6H/-PT30M'],
    [{ start: { hours: 1 }, end: { months: 1 } }, 'PT1H/P1M'],
    [{ start: { days: -7 }, end: undefined }, '-P7D/..'],
    [{ start: undefined, end: { days: 3 } }, '../P3D'],
    [{ start: { hours: -1.5 }, end: { hours: 0 } }, '-PT1.5H/PT0S'],
  ])('is written and read: %j', (interval, text) => {
    expect(periodToQuery({ interval })).toBe(text)
    const read = periodFromQuery(text, now)!
    expect(periodToQuery(read)).toBe(text)
  })

  it('has the name of the preset with the same window', () => {
    const week = {
      label: 'Last week',
      start: { week: -1 },
      end: { week: 0 },
    }
    expect(periodFromQuery('-P1W/PT0S', now, [week])?.interval).toBe(week)
    expect(periodFromQuery('-P2W/PT0S', now, [week])?.interval).toEqual({
      start: { weeks: -2 },
      end: { seconds: 0 },
    })
  })
})

describe('a fixed period', () => {
  it('has the offset of each time and an exclusive end', () => {
    // The clock goes back on 25 October
    const days = fixed('2026-10-23T22:00:00Z', '2026-10-26T22:59:59.999Z')
    const text = '2026-10-24T00:00+02:00/2026-10-27T00:00+01:00'
    expect(periodToQuery(days)).toBe(text)
    const read = periodFromQuery(text, now)!
    expect(read.end).toEqual(new Date('2026-10-26T23:00:00Z'))
    expect(getPeriodKey(read)).toBe(getPeriodKey(days))
  })

  it('is the same in another zone', () => {
    const text = '2026-05-03T05:30+05:30/2026-05-03T12:00Z'
    const read = periodFromQuery(text, now)!
    expect(periodToQuery(read)).toBe(
      '2026-05-03T02:00+02:00/2026-05-03T14:00+02:00',
    )
    // A plus that was not encoded
    expect(periodFromQuery(text.replace('+', ' '), now)).toEqual(read)
  })

  it('keeps an old local time with seconds in its offset', () => {
    const old = fixed('1930-01-01T00:00:00Z', '1930-01-02T00:00:00Z')
    expect(getPeriodKey(periodFromQuery(periodToQuery(old), now)!)).toBe(
      getPeriodKey(old),
    )
  })
})

it('writes nothing for the default and for Custom without dates', () => {
  expect(periodToQuery({ interval: 'default' })).toBeUndefined()
  expect(periodToQuery({ interval: 'custom' })).toBeUndefined()
  expect(periodToQuery({ interval: {} })).toBeUndefined()
})

it.each([
  undefined,
  null,
  '',
  '/',
  '../..',
  'last week',
  '-P7D',
  'P/P',
  '-P7D/P',
  '-P7D/..x',
  '-P7D/PT0S/P1D',
  'P2D/-P2D',
  'PT0S/PT0S',
  '-P99999Y/PT0S',
  '-P7D/2026-05-23T00:00Z',
  '2026-05-03/2026-05-23',
  '2026-05-03T00:00/2026-05-23T00:00',
  '2026-02-30T00:00Z/2026-05-23T00:00Z',
  '2026-05-23T00:00Z/2026-05-03T00:00Z',
  '2026-05-23T00:00Z/2026-05-23T00:00Z',
  '<img src=x onerror=alert(1)>/PT0S',
  `-P${'1'.repeat(200)}D/PT0S`,
  `2026-05-03T00:00:00.${'0'.repeat(200)}Z/2026-05-23T00:00Z`,
  [['-P7D/PT0S', '-P1D/PT0S']],
])('does not read %j', (value) => {
  expect(periodFromQuery(value, now)).toBeUndefined()
})
