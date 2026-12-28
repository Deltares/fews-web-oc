import {
  afterEach,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from 'vite-plus/test'
import {
  convertJSDateToFewsPiParameter,
  toDateAbsDifferenceString,
  toHumanReadableDate,
  toHumanReadableDateTime,
  toHumanReadableTime,
  toShortHumanReadableDate,
} from '.'
import { setDisplayTimeZone, SYSTEM_TIME_ZONE } from './timeZone'

afterEach(() => {
  setDisplayTimeZone(SYSTEM_TIME_ZONE)
})

describe('toDateAbsDifferenceString', () => {
  test('with valid dates', () => {
    const startDate = new Date('2023-10-01T00:00:00Z')
    const endDate = new Date('2023-10-02T12:30:45Z')
    const result = toDateAbsDifferenceString(startDate, endDate)
    expect(result).toBe('1d 12h')
  })
  test('with invalid start date', () => {
    const startDate = null
    const endDate = new Date('2023-10-02T12:30:45Z')
    const result = toDateAbsDifferenceString(startDate, endDate)
    expect(result).toBe('—')
  })
  test('with invalid end date', () => {
    const startDate = new Date('2023-10-01T00:00:00Z')
    const endDate = null
    const result = toDateAbsDifferenceString(startDate, endDate)
    expect(result).toBe('—')
  })
  test('with both dates invalid', () => {
    const startDate = null
    const endDate = null
    const result = toDateAbsDifferenceString(startDate, endDate)
    expect(result).toBe('—')
  })
  test('with relative format', () => {
    const startDate = new Date('2023-10-01T00:00:00Z')
    const endDate = new Date('2023-10-02T12:30:45Z')
    const result = toDateAbsDifferenceString(startDate, endDate, {
      relativeFormat: true,
    })
    expect(result).toBe('in 1d 12h')
  })
  test('with relative format and negative duration', () => {
    const startDate = new Date('2023-10-02T12:30:45Z')
    const endDate = new Date('2023-10-01T00:00:00Z')
    const result = toDateAbsDifferenceString(startDate, endDate, {
      relativeFormat: true,
    })
    expect(result).toBe('1d 12h ago')
  })
  test('with exclude seconds', () => {
    const startDate = new Date('2023-10-01T00:00:00Z')
    const endDate = new Date('2023-10-02T12:30:45Z')
    const result = toDateAbsDifferenceString(startDate, endDate, {
      excludeSeconds: true,
    })
    expect(result).toBe('1d 12h')
  })
  test('with zero duration', () => {
    const startDate = new Date('2023-10-01T00:00:00Z')
    const endDate = new Date('2023-10-01T00:00:00Z')
    const result = toDateAbsDifferenceString(startDate, endDate)
    expect(result).toBe('0s')
  })
  test('with negative duration', () => {
    const startDate = new Date('2023-10-02T12:30:45Z')
    const endDate = new Date('2023-10-01T00:00:00Z')
    const result = toDateAbsDifferenceString(startDate, endDate)
    expect(result).toBe('1d 12h')
  })
  test('with only weeks', () => {
    const startDate = new Date('2023-10-01T00:00:00Z')
    const endDate = new Date('2023-10-15T00:00:00Z')
    const result = toDateAbsDifferenceString(startDate, endDate)
    expect(result).toBe('2w')
  })
  test('with only days', () => {
    const startDate = new Date('2023-10-01T00:00:00Z')
    const endDate = new Date('2023-10-05T00:00:00Z')
    const result = toDateAbsDifferenceString(startDate, endDate)
    expect(result).toBe('4d')
  })
  test('with only hours', () => {
    const startDate = new Date('2023-10-01T00:00:00Z')
    const endDate = new Date('2023-10-01T05:00:00Z')
    const result = toDateAbsDifferenceString(startDate, endDate)
    expect(result).toBe('5h')
  })
  test('with only minutes', () => {
    const startDate = new Date('2023-10-01T00:00:00Z')
    const endDate = new Date('2023-10-01T00:05:00Z')
    const result = toDateAbsDifferenceString(startDate, endDate)
    expect(result).toBe('5m')
  })
  test('with only seconds', () => {
    const startDate = new Date('2023-10-01T00:00:00Z')
    const endDate = new Date('2023-10-01T00:00:05Z')
    const result = toDateAbsDifferenceString(startDate, endDate)
    expect(result).toBe('5s')
  })
  test('with only weeks and days', () => {
    const startDate = new Date('2023-10-01T00:00:00Z')
    const endDate = new Date('2023-10-15T00:00:00Z')
    const result = toDateAbsDifferenceString(startDate, endDate)
    expect(result).toBe('2w')
  })
  test('with only days and hours', () => {
    const startDate = new Date('2023-10-01T00:00:00Z')
    const endDate = new Date('2023-10-05T05:00:00Z')
    const result = toDateAbsDifferenceString(startDate, endDate)
    expect(result).toBe('4d 5h')
  })
  test('with only hours and minutes', () => {
    const startDate = new Date('2023-10-01T00:00:00Z')
    const endDate = new Date('2023-10-01T05:30:00Z')
    const result = toDateAbsDifferenceString(startDate, endDate)
    expect(result).toBe('5h 30m')
  })
  test('with only minutes and seconds', () => {
    const startDate = new Date('2023-10-01T00:00:00Z')
    const endDate = new Date('2023-10-01T00:05:30Z')
    const result = toDateAbsDifferenceString(startDate, endDate)
    expect(result).toBe('5m 30s')
  })
  test('with only weeks and hours', () => {
    const startDate = new Date('2023-10-01T00:00:00Z')
    const endDate = new Date('2023-10-08T05:00:00Z')
    const result = toDateAbsDifferenceString(startDate, endDate)
    expect(result).toBe('1w 5h')
  })
})

describe('convertJSDateToFewsPiParameter', () => {
  test('with standard date', () => {
    const date = new Date('2023-10-01T12:30:45.123Z')
    const result = convertJSDateToFewsPiParameter(date)
    expect(result).toBe('2023-10-01T12:30:45Z')
  })

  test('with midnight time', () => {
    const date = new Date('2023-10-01T00:00:00.000Z')
    const result = convertJSDateToFewsPiParameter(date)
    expect(result).toBe('2023-10-01T00:00:00Z')
  })

  test('with end of day time', () => {
    const date = new Date('2023-10-01T23:59:59.999Z')
    const result = convertJSDateToFewsPiParameter(date)
    expect(result).toBe('2023-10-01T23:59:59Z')
  })

  test('removes milliseconds', () => {
    const date = new Date('2023-10-15T14:25:36.567Z')
    const result = convertJSDateToFewsPiParameter(date)
    expect(result).not.toContain('.')
    expect(result).toBe('2023-10-15T14:25:36Z')
  })

  test('with single digit milliseconds', () => {
    const date = new Date('2023-10-15T14:25:36.001Z')
    const result = convertJSDateToFewsPiParameter(date)
    expect(result).toBe('2023-10-15T14:25:36Z')
  })

  test('check date with other timezones', () => {
    const date = new Date('2023-10-15T14:25:36.789+02:00')
    const result = convertJSDateToFewsPiParameter(date)
    expect(result).toBe('2023-10-15T12:25:36Z')
  })

  test('ends with Z', () => {
    const date = new Date('2023-10-15T14:25:36.789Z')
    const result = convertJSDateToFewsPiParameter(date)
    expect(result).toMatch(/Z$/)
  })
})

describe('human-readable dates in a display time zone', () => {
  const date = new Date('2026-01-01T03:04:05Z')

  // The short form depends on the current year
  beforeEach(() => vi.useFakeTimers({ now: new Date('2026-01-02T00:00:00Z') }))
  afterEach(() => vi.useRealTimers())

  test('UTC', () => {
    setDisplayTimeZone('UTC')
    expect(toHumanReadableDate(date)).toBe('1 Jan 2026')
    expect(toHumanReadableDateTime(date)).toBe('1 Jan 2026, 03:04:05')
    expect(toHumanReadableTime(date)).toBe('03:04')
    expect(toShortHumanReadableDate(date)).toBe('1 Jan, 03:04')
  })

  test('America/New_York', () => {
    setDisplayTimeZone('America/New_York')
    expect(toHumanReadableDate(date)).toBe('31 Dec 2025')
    expect(toHumanReadableDateTime(date)).toBe('31 Dec 2025, 22:04:05')
    expect(toHumanReadableTime(date)).toBe('22:04')
    expect(toShortHumanReadableDate(date)).toBe('31 Dec 2025, 22:04')
  })
})

describe('toShortHumanReadableDate', () => {
  afterEach(() => {
    vi.useRealTimers()
    setDisplayTimeZone('system')
  })

  test('leaves out the year only in the current year', () => {
    setDisplayTimeZone('Europe/Amsterdam')
    vi.useFakeTimers({ now: new Date('2026-06-01T00:00:00Z') })
    expect(toShortHumanReadableDate('2026-03-01T12:00:00Z')).toBe(
      '1 Mar, 13:00',
    )
    expect(toShortHumanReadableDate('2025-03-01T12:00:00Z')).toBe(
      '1 Mar 2025, 13:00',
    )
    // Already in 2026 in the display time zone
    expect(toShortHumanReadableDate('2025-12-31T23:30:00Z')).toBe(
      '1 Jan, 00:30',
    )
    expect(toShortHumanReadableDate(undefined)).toBe('—')
    expect(toShortHumanReadableDate('invalid')).toBe('Invalid Date')
  })
})
