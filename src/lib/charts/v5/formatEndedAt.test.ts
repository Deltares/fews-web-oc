import { afterEach, describe, expect, it } from 'vite-plus/test'
import { formatDisplayDate } from '@/lib/date/formatDisplayDate'
import { setDisplayTimeZone } from '@/lib/date/timeZone'
import { formatCrossSectionEndedAt } from './formatEndedAt'

describe('formatCrossSectionEndedAt', () => {
  afterEach(() => {
    setDisplayTimeZone('system')
  })

  it('shows time only when ended and selected are on the same day in the display time zone', () => {
    setDisplayTimeZone('UTC')
    const ended = Date.UTC(2026, 11, 24, 1, 0)
    const selected = Date.UTC(2026, 11, 24, 19, 0)

    const result = formatCrossSectionEndedAt(ended, selected, (value, key) =>
      formatDisplayDate(value, key, 'en-GB'),
    )
    expect(result).toBe('01:00')
  })

  it('includes day and month when ended is on an earlier day in the display time zone', () => {
    setDisplayTimeZone('UTC')
    const ended = Date.UTC(2026, 11, 24, 1, 0)
    const selected = Date.UTC(2026, 11, 25, 6, 0)

    expect(
      formatCrossSectionEndedAt(ended, selected, (value, key) =>
        formatDisplayDate(value, key, 'en-GB'),
      ),
    ).toBe('24 Dec, 01:00')

    expect(
      formatCrossSectionEndedAt(ended, selected, (value, key) =>
        formatDisplayDate(value, key, 'de'),
      ),
    ).toBe('24. Dez., 01:00')
  })

  it('compares calendar days in the display time zone, not UTC', () => {
    // 22:30Z and 23:30Z are the same day in UTC, but 23:30 and 00:30 (+1 day) in Europe/Amsterdam.
    const ended = Date.UTC(2026, 11, 24, 22, 30)
    const selected = Date.UTC(2026, 11, 24, 23, 30)

    setDisplayTimeZone('UTC')
    expect(
      formatCrossSectionEndedAt(ended, selected, (value, key) =>
        formatDisplayDate(value, key, 'en-GB'),
      ),
    ).toBe('22:30')

    setDisplayTimeZone('Europe/Amsterdam')
    expect(
      formatCrossSectionEndedAt(ended, selected, (value, key) =>
        formatDisplayDate(value, key, 'en-GB'),
      ),
    ).toBe('24 Dec, 23:30')

    // 23:30Z and 00:30Z next day are different days in UTC, but 18:30 and 19:30 same day in America/New_York.
    const endedLateUtc = Date.UTC(2026, 11, 24, 23, 30)
    const selectedEarlyUtc = Date.UTC(2026, 11, 25, 0, 30)
    setDisplayTimeZone('America/New_York')
    expect(
      formatCrossSectionEndedAt(endedLateUtc, selectedEarlyUtc, (value, key) =>
        formatDisplayDate(value, key, 'en-GB'),
      ),
    ).toBe('18:30')
  })
})
