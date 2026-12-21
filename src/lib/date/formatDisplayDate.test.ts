import { afterEach, expect, test } from 'vitest'
import { i18n } from '@/plugins/i18n'
import { formatDisplayDate } from './formatDisplayDate'
import { displayDateFormats, type DisplayDateFormat } from './formats'
import { setDisplayTimeZone } from './timeZone'
import { toHumanReadableDateTime } from '.'

afterEach(() => {
  i18n.global.locale.value = 'en-GB'
  setDisplayTimeZone('system')
})

const instant = '2026-01-02T23:04:05Z'
const expected = {
  date: ['03/01/2026', '03.01.2026'],
  time: ['00:04', '00:04'],
  timeSeconds: ['00:04:05', '00:04:05'],
  dateTime: ['03/01/2026, 00:04', '03.01.2026, 00:04'],
  dateTimeSeconds: ['03/01/2026, 00:04:05', '03.01.2026, 00:04:05'],
  shortDateTime: ['03 Jan, 00:04', '03. Jan., 00:04'],
  mediumDate: ['03 Jan 2026', '03. Jan. 2026'],
  weekdayDate: ['Sat, 3 Jan 2026', 'Sa., 3. Jan. 2026'],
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
  expect(toHumanReadableDateTime(instant)).toBe('02/01/2026, 23:04:05')
  i18n.global.locale.value = 'de'
  setDisplayTimeZone('Europe/Berlin')
  expect(toHumanReadableDateTime(instant)).toBe('03.01.2026, 00:04:05')
  expect(toHumanReadableDateTime(null)).toBe('—')
  expect(toHumanReadableDateTime('invalid')).toBe('Invalid Date')
})
