import { afterEach, describe, expect, it } from 'vite-plus/test'
import { DateTime } from 'luxon'
import { setDisplayTimeZone } from '@/lib/date/timeZone'
import {
  getWholeDays,
  readTypedTime,
  stepPeriod,
  type Period,
} from '@/lib/TimeControl/stepPeriod'

const zone = (name: string) => {
  setDisplayTimeZone(name)
  const toDate = (text: string) => DateTime.fromISO(text, { zone: name })
  return {
    period: (start: string, end: string): Period => [
      toDate(start).toJSDate(),
      toDate(end).toJSDate(),
    ],
    text: (period: Period) =>
      period.map((date) =>
        DateTime.fromJSDate(date, { zone: name }).toFormat(
          "yyyy-MM-dd'T'HH:mm",
        ),
      ),
  }
}

afterEach(() => setDisplayTimeZone('system'))

describe('stepPeriod', () => {
  it.each([
    // Hours: exactly as long, next to each other
    [
      '2026-12-20T14:00',
      '2026-12-20T20:00',
      '2026-12-20T20:00',
      '2026-12-21T02:00',
    ],
    // A calendar month, several of them, and a year
    ['2026-01-01', '2026-02-01', '2026-02-01', '2026-03-01'],
    ['2025-12-01', '2026-03-01', '2026-03-01', '2026-06-01'],
    ['2024-01-01', '2025-01-01', '2025-01-01', '2026-01-01'],
    // Not a calendar month
    ['2026-01-02', '2026-02-02', '2026-02-02', '2026-03-05'],
    // Over the change to summer time and to winter time
    ['2026-03-28', '2026-03-29', '2026-03-29', '2026-03-30'],
    ['2026-03-29', '2026-03-30', '2026-03-30', '2026-03-31'],
    ['2026-10-24', '2026-10-25', '2026-10-25', '2026-10-26'],
    ['2026-10-25', '2026-10-26', '2026-10-26', '2026-10-27'],
    [
      '2026-03-22T09:31',
      '2026-03-29T09:31',
      '2026-03-29T09:31',
      '2026-04-05T09:31',
    ],
    [
      '2026-10-18T09:31',
      '2026-10-25T09:31',
      '2026-10-25T09:31',
      '2026-11-01T09:31',
    ],
    // Six hours stay six hours
    [
      '2026-03-28T20:00',
      '2026-03-29T00:00',
      '2026-03-29T00:00',
      '2026-03-29T05:00',
    ],
    [
      '2026-10-24T20:00',
      '2026-10-25T00:00',
      '2026-10-25T00:00',
      '2026-10-25T03:00',
    ],
  ])('%s – %s becomes %s – %s, and back', (start, end, nextStart, nextEnd) => {
    const { period, text } = zone('Europe/Amsterdam')
    const from = period(start, end)
    const to = period(nextStart, nextEnd)
    expect(text(stepPeriod(from, 1))).toEqual(text(to))
    if (start.endsWith('02')) return // 31 days back is not 28 days
    expect(stepPeriod(stepPeriod(from, 1), -1)).toEqual(from)
  })

  it('steps in a zone with half hours', () => {
    const { period, text } = zone('Asia/Kolkata')
    expect(text(stepPeriod(period('2026-05-01', '2026-06-01'), -1))).toEqual([
      '2026-04-01T00:00',
      '2026-05-01T00:00',
    ])
  })

  it('knows days that do not start at 00:00', () => {
    // The clock of this zone goes from 00:00 to 01:00
    const { text } = zone('Africa/Cairo')
    const day = (date: string) =>
      DateTime.fromISO(date, { zone: 'Africa/Cairo' }).startOf('day').toJSDate()
    const period: Period = [day('2026-04-24'), day('2026-04-25')]
    expect(text(period)[0]).toBe('2026-04-24T01:00')
    expect(text(stepPeriod(period, 1))).toEqual([
      '2026-04-25T00:00',
      '2026-04-26T00:00',
    ])
  })

  it('moves the hour that is there twice by an hour', () => {
    zone('Europe/Amsterdam')
    const period: Period = [
      new Date('2026-10-25T00:30:00Z'),
      new Date('2026-10-25T01:30:00Z'),
    ]
    expect(stepPeriod(period, 1)).toEqual([
      new Date('2026-10-25T01:30:00Z'),
      new Date('2026-10-25T02:30:00Z'),
    ])
  })
})

describe('readTypedTime', () => {
  it('reads in the display time zone', () => {
    setDisplayTimeZone('Asia/Kolkata')
    expect(readTypedTime('2026-12-20T14:00', 'start').date).toEqual(
      new Date('2026-12-20T08:30:00Z'),
    )
  })

  it.each([null, '', 'text', '0202-12-20T14:00', '2026-13-20T14:00'])(
    'does not read %s',
    (text) => {
      expect(readTypedTime(text, 'start')).toEqual({ error: 'incomplete' })
    },
  )

  it('says that a time is skipped by summer time', () => {
    setDisplayTimeZone('Europe/Amsterdam')
    expect(readTypedTime('2026-03-29T02:30', 'end')).toEqual({
      error: 'skipped',
    })
  })

  it('has both times of the hour that is there twice', () => {
    setDisplayTimeZone('Europe/Amsterdam')
    expect(readTypedTime('2026-10-25T02:30', 'start').date).toEqual(
      new Date('2026-10-25T00:30:00Z'),
    )
    expect(readTypedTime('2026-10-25T02:30', 'end').date).toEqual(
      new Date('2026-10-25T01:30:00Z'),
    )
  })
})

describe('getWholeDays', () => {
  it('has the last day, not the midnight it ends at', () => {
    const { period } = zone('Europe/Amsterdam')
    expect(getWholeDays(period('2026-10-24', '2026-10-26'))).toEqual([
      '2026-10-24',
      '2026-10-25',
    ])
    expect(getWholeDays(period('2026-10-24', '2026-10-26T01:00'))).toBe(
      undefined,
    )
  })
})
