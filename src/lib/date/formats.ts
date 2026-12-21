const date = { day: '2-digit', month: '2-digit', year: 'numeric' } as const
const time = { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' } as const
const timeSeconds = { ...time, second: '2-digit' } as const
const mediumDate = { ...date, month: 'short' } as const

export const displayDateFormats = {
  date,
  time,
  timeSeconds,
  dateTime: { ...date, ...time },
  dateTimeSeconds: { ...date, ...timeSeconds },
  shortDateTime: { day: '2-digit', month: 'short', ...time },
  mediumDate,
  weekdayDate: { ...mediumDate, day: 'numeric', weekday: 'short' },
  tableDateTime: { ...mediumDate, day: 'numeric', ...time },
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
