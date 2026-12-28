// @vitest-environment jsdom
import { afterEach, describe, expect, test } from 'vite-plus/test'
import { formatAge as format } from '@/lib/date/formatAge'
import { i18n, setI18nLanguage } from '@/plugins/i18n'

const baseNow = new Date('2026-12-25T02:00:00Z')

const formatAge = (value: string, now: Date) =>
  format(value, now, (key, count) => i18n.global.t(key, count))

afterEach(async () => {
  await setI18nLanguage(i18n, 'en-GB')
})

describe('formatAge', () => {
  test('formats minutes, hours, and days in English', async () => {
    await setI18nLanguage(i18n, 'en-GB')
    expect(formatAge('2026-12-25T01:59:30Z', baseNow)).toBe('< 1 min old')
    expect(formatAge('2026-12-25T01:45:00Z', baseNow)).toBe('15 min old')
    expect(formatAge('2026-12-24T00:00:00Z', baseNow)).toBe('26 h old')
    expect(formatAge('2026-12-23T00:00:00Z', baseNow)).toBe('50 h old')
    expect(formatAge('2026-12-22T02:00:00Z', baseNow)).toBe('3 days old')
  })

  test('formats minutes, hours, and days in German', async () => {
    await setI18nLanguage(i18n, 'de-DE')
    expect(formatAge('2026-12-25T01:59:30Z', baseNow)).toBe('< 1 Min. alt')
    expect(formatAge('2026-12-25T01:45:00Z', baseNow)).toBe('15 Min. alt')
    expect(formatAge('2026-12-24T00:00:00Z', baseNow)).toBe('26 Std. alt')
    expect(formatAge('2026-12-23T00:00:00Z', baseNow)).toBe('50 Std. alt')
    expect(formatAge('2026-12-22T02:00:00Z', baseNow)).toBe('3 Tage alt')
  })

  test('returns undefined for future, invalid, or empty dates', () => {
    expect(formatAge('2026-12-25T03:00:00Z', baseNow)).toBeUndefined()
    expect(formatAge('unknown run', baseNow)).toBeUndefined()
    expect(formatAge('', baseNow)).toBeUndefined()
  })
})
