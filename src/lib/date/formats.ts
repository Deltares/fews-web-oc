// One notation for all dates: the month in letters, following the language.
const date = { day: 'numeric', month: 'short', year: 'numeric' } as const
const time = { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' } as const
const timeSeconds = { ...time, second: '2-digit' } as const
const dateTime = { ...date, ...time } as const
const dateTimeSeconds = { ...date, ...timeSeconds } as const
const zone = { timeZoneName: 'short' } as const

export const displayDateFormats = {
  date,
  time,
  timeSeconds,
  dateTime,
  dateTimeSeconds,
  timeZone: { ...time, ...zone },
  dateTimeZone: { ...dateTime, ...zone },
  dateTimeSecondsZone: { ...dateTimeSeconds, ...zone },
  // Without the year, for narrow lists. See `toShortHumanReadableDate`.
  shortDateTime: { day: 'numeric', month: 'short', ...time },
  mediumDate: date,
  weekdayDate: { ...date, weekday: 'short' },
  weekdayDay: { day: 'numeric', month: 'short', weekday: 'short' },
  tableDateTime: dateTime,
  day: { day: 'numeric', month: 'short' },
  month: { month: 'short' },
  year: { year: 'numeric' },
} as const satisfies Record<string, Intl.DateTimeFormatOptions>

export type DisplayDateFormat = keyof typeof displayDateFormats

// Passing a time zone to vue-i18n's d() bypasses its formatter cache.
const formatters = new WeakMap<
  Intl.DateTimeFormatOptions,
  Map<string, Intl.DateTimeFormat>
>()

export function getDateFormatter(
  options: Intl.DateTimeFormatOptions,
  locale: string,
  timeZone?: string,
) {
  let cache = formatters.get(options)
  if (!cache) {
    cache = new Map()
    formatters.set(options, cache)
  }
  const key = `${locale}|${timeZone ?? ''}`
  let formatter = cache.get(key)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(locale, { ...options, timeZone })
    cache.set(key, formatter)
  }
  return formatter
}
