import { afterEach, describe, expect, it } from 'vite-plus/test'
import { formatPeriodEnds } from '@/lib/charts/formatPeriod'
import { setDisplayTimeZone } from '@/lib/date/timeZone'
import { i18n } from '@/plugins/i18n'

describe('formatPeriodEnds', () => {
  afterEach(() => {
    i18n.global.locale.value = 'en-GB'
  })

  it.each([
    ['en-GB', '3', '22 May 2026'],
    ['en-US', 'May 3', 'May 22, 2026'],
    ['en', 'May 3', 'May 22, 2026'],
  ])('writes a period of one month in %s', (locale, start, end) => {
    setDisplayTimeZone('UTC')
    i18n.global.locale.value = locale

    expect(
      formatPeriodEnds(
        new Date('2026-05-03T00:00:00Z'),
        new Date('2026-05-22T12:00:00Z'),
      ),
    ).toEqual({ start, end })
  })
})
