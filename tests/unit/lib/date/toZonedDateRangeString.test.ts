// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test } from 'vite-plus/test'
import { toZonedDateRangeString } from '@/lib/date'
import { i18n, setI18nLanguage } from '@/plugins/i18n'

beforeEach(() => setI18nLanguage(i18n, 'en-GB'))
afterEach(() => setI18nLanguage(i18n, 'en-GB'))

test('has no seconds and says the zone once', () => {
  const text = toZonedDateRangeString(
    '2026-12-26T01:15:30Z',
    '2026-12-26T06:45:30Z',
  )
  expect(text).toMatch(/\d\d:15 → .*\d\d:45 ?\S+$/)
  expect(text).not.toContain(':30')
})

test('does not make up a date', () => {
  expect(toZonedDateRangeString(undefined, undefined)).not.toMatch(/\d/)
})
