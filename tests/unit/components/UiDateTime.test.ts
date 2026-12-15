import { describe, expect, it } from 'vitest'
import {
  fromIsoDate,
  fromIsoDateTime,
  fromIsoTime,
  getTimeZoneShortName,
  isSameInstant,
  isValidDate,
  resolveNativePicker,
  toIsoDate,
  toIsoDateTime,
  toIsoTime,
} from '@/components/ui/date-time/conversion'

describe('date-time conversion helpers', () => {
  it('formats and parses ISO date/time strings in an explicit time zone', () => {
    // 2026-07-15T22:30:00Z is 2026-07-16 00:30 in Europe/Amsterdam (CEST, UTC+2)
    const instant = new Date('2026-07-15T22:30:00Z')

    expect(toIsoDate(instant, 'UTC')).toBe('2026-07-15')
    expect(toIsoTime(instant, 'hour', 'UTC')).toBe('22:00')
    expect(toIsoTime(instant, 'minute', 'UTC')).toBe('22:30')
    expect(toIsoDateTime(instant, 'hour', 'UTC')).toBe('2026-07-15T22:00')
    expect(toIsoDateTime(instant, 'minute', 'UTC')).toBe('2026-07-15T22:30')
    expect(toIsoDateTime(instant, 'second', 'UTC')).toBe('2026-07-15T22:30:00')

    expect(toIsoDate(instant, 'Europe/Amsterdam')).toBe('2026-07-16')
    expect(toIsoTime(instant, 'minute', 'Europe/Amsterdam')).toBe('00:30')
    expect(toIsoDateTime(instant, 'minute', 'Europe/Amsterdam')).toBe(
      '2026-07-16T00:30',
    )

    const roundTrip = fromIsoDateTime('2026-07-16T00:30', 'Europe/Amsterdam')
    expect(roundTrip?.toISOString()).toBe('2026-07-15T22:30:00.000Z')
  })

  it('preserves time when changing date and preserves date when changing time', () => {
    const base = new Date('2026-10-16T14:45:00Z')

    const movedDate = fromIsoDate('2026-10-20', base, 'UTC')
    expect(movedDate?.toISOString()).toBe('2026-10-20T14:45:00.000Z')

    const movedTime = fromIsoTime('08:15', base, 'UTC')
    expect(movedTime?.toISOString()).toBe('2026-10-16T08:15:00.000Z')

    const noBaseDate = fromIsoDate('2026-10-20', null, 'UTC')
    expect(noBaseDate?.toISOString()).toBe('2026-10-20T00:00:00.000Z')
  })

  it('returns null / empty string for invalid dates and strings', () => {
    const invalid = new Date('not-a-date')
    expect(isValidDate(invalid)).toBe(false)
    expect(toIsoDate(invalid, 'UTC')).toBe('')
    expect(toIsoTime(invalid, 'minute', 'UTC')).toBe('')
    expect(toIsoDateTime(invalid, 'minute', 'UTC')).toBe('')
    expect(fromIsoDateTime('', 'UTC')).toBeNull()
    expect(fromIsoDateTime('invalid', 'UTC')).toBeNull()
    expect(fromIsoDate('invalid', null, 'UTC')).toBeNull()
    expect(fromIsoTime('xx:yy', null, 'UTC')).toBeNull()
  })

  it('compares instants safely to prevent programmatic update loops', () => {
    const a = new Date('2026-10-16T12:00:00Z')
    const b = new Date('2026-10-16T12:00:00Z')
    const c = new Date('2026-10-16T13:00:00Z')
    expect(isSameInstant(a, b)).toBe(true)
    expect(isSameInstant(a, c)).toBe(false)
    expect(isSameInstant(null, undefined)).toBe(true)
    expect(isSameInstant(a, null)).toBe(false)
  })

  it('resolves native picker preference based on density and global touch state', () => {
    expect(resolveNativePicker(true, 'compact', false)).toBe(true)
    expect(resolveNativePicker(false, 'touch', true)).toBe(false)
    expect(resolveNativePicker('auto', 'touch', false)).toBe(true)
    expect(resolveNativePicker('auto', 'compact', true)).toBe(false)
    expect(resolveNativePicker('auto', undefined, true)).toBe(true)
    expect(resolveNativePicker('auto', undefined, false)).toBe(false)
  })

  it('formats short time zone names', () => {
    const label = getTimeZoneShortName(
      new Date('2026-10-16T12:00:00Z'),
      'UTC',
      'en-GB',
    )
    expect(label).toContain('UTC')
  })
})
