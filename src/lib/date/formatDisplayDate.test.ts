import { afterEach, expect, test } from 'vite-plus/test'
import { i18n } from '@/plugins/i18n'
import {
  formatDisplayDate,
  formatDisplayDateOrText,
  formatDisplayDateParts,
} from './formatDisplayDate'
import { displayDateFormats, type DisplayDateFormat } from './formats'
import { setDisplayTimeZone } from './timeZone'
import { toHumanReadableDateTime } from '.'

afterEach(() => {
  i18n.global.locale.value = 'en-GB'
  setDisplayTimeZone('system')
})

const instant = '2026-01-02T23:04:05Z'
const expected = {
  date: ['3 Jan 2026', '3. Jan. 2026'],
  time: ['00:04', '00:04'],
  timeSeconds: ['00:04:05', '00:04:05'],
  dateTime: ['3 Jan 2026, 00:04', '3. Jan. 2026, 00:04'],
  dateTimeSeconds: ['3 Jan 2026, 00:04:05', '3. Jan. 2026, 00:04:05'],
  timeZone: ['00:04 CET', '00:04 MEZ'],
  dateTimeZone: ['3 Jan 2026, 00:04 CET', '3. Jan. 2026, 00:04 MEZ'],
  dateTimeSecondsZone: [
    '3 Jan 2026, 00:04:05 CET',
    '3. Jan. 2026, 00:04:05 MEZ',
  ],
  shortDateTime: ['3 Jan, 00:04', '3. Jan., 00:04'],
  mediumDate: ['3 Jan 2026', '3. Jan. 2026'],
  weekdayDate: ['Sat, 3 Jan 2026', 'Sa., 3. Jan. 2026'],
  weekdayDay: ['Sat 3 Jan', 'Sa., 3. Jan.'],
  tableDateTime: ['3 Jan 2026, 00:04', '3. Jan. 2026, 00:04'],
  day: ['3 Jan', '3. Jan.'],
  month: ['Jan', 'Jan'],
  year: ['2026', '2026'],
} satisfies Record<DisplayDateFormat, [string, string]>

test.each(['en-GB', 'de'])(
  'registers and formats every display date in %s',
  (locale) => {
    setDisplayTimeZone('Europe/Berlin')
    i18n.global.locale.value = locale
    expect(i18n.global.getDateTimeFormat(locale)).toEqual(displayDateFormats)
    for (const key of Object.keys(expected) as DisplayDateFormat[]) {
      expect(formatDisplayDate(instant, key)).toBe(
        expected[key][locale === 'de' ? 1 : 0],
      )
    }
  },
)

test('updates existing date helpers after changing settings', () => {
  setDisplayTimeZone('UTC')
  expect(toHumanReadableDateTime(instant)).toBe('2 Jan 2026, 23:04:05')
  i18n.global.locale.value = 'de'
  setDisplayTimeZone('Europe/Berlin')
  expect(toHumanReadableDateTime(instant)).toBe('3. Jan. 2026, 00:04:05')
  expect(toHumanReadableDateTime(null)).toBe('—')
  expect(toHumanReadableDateTime('invalid')).toBe('Invalid Date')
})

test.each(['en-GB', 'de'])(
  'splits a date with time zone into its parts in %s',
  (locale) => {
    setDisplayTimeZone('Europe/Berlin')
    for (const key of ['dateTimeZone', 'dateTimeSecondsZone'] as const) {
      const value = new Date(instant)
      const { date, time, zone } = formatDisplayDateParts(value, key, locale)
      expect(date + time + zone).toBe(formatDisplayDate(value, key, locale))
      expect(time).toMatch(/^00:04(:05)?$/)
      expect(zone.trim()).toBe(locale === 'de' ? 'MEZ' : 'CET')
    }
  },
)

test('shows an invalid date as such when split into parts', () => {
  expect(formatDisplayDateParts(new Date('x'), 'dateTimeZone')).toEqual({
    date: '',
    shortDate: '',
    time: 'Invalid Date',
    zone: '',
  })
})

test('shows server text that is not a date as it is', () => {
  setDisplayTimeZone('UTC')
  expect(formatDisplayDateOrText(instant, 'dateTime')).toBe('2 Jan 2026, 23:04')
  expect(formatDisplayDateOrText('next run', 'dateTime')).toBe('next run')
  expect(formatDisplayDateOrText('', 'dateTime')).toBe('')
  expect(formatDisplayDateOrText(undefined, 'dateTime')).toBe('')
})

test('gives the date without its year, for narrow places', () => {
  const date = new Date(2026, 11, 26, 18)
  for (const [locale, shortDate] of [
    ['en-GB', '26 Dec, '],
    ['de', '26. Dez., '],
  ]) {
    expect(formatDisplayDateParts(date, 'dateTimeZone', locale).shortDate).toBe(
      shortDate,
    )
  }
})
