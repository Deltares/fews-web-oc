import { DateTime } from 'luxon'
import { getUiNow, getUiTimeZone } from '../config'
import type { UiFieldDensity } from '../field/classes'

export type DateTimeGranularity = 'hour' | 'minute' | 'second'

const timeFormats: Record<DateTimeGranularity, string> = {
  hour: "HH':00'",
  minute: 'HH:mm',
  second: 'HH:mm:ss',
}

const dateTimeFormats: Record<DateTimeGranularity, string> = {
  hour: "yyyy-MM-dd'T'HH':00'",
  minute: "yyyy-MM-dd'T'HH:mm",
  second: "yyyy-MM-dd'T'HH:mm:ss",
}
export type NativeOnTouch = 'auto' | boolean

/** Luxon's name for the time zone of the browser */
const SYSTEM_TIME_ZONE = 'system'

function resolveZone(timeZone?: string): string {
  return timeZone ?? getUiTimeZone() ?? SYSTEM_TIME_ZONE
}

function toZonedDateTime(date: Date, timeZone?: string): DateTime {
  return DateTime.fromJSDate(date, { zone: resolveZone(timeZone) })
}

export function isValidDate(date: Date | null | undefined): date is Date {
  return date instanceof Date && !Number.isNaN(date.getTime())
}

export function isSameInstant(
  a: Date | null | undefined,
  b: Date | null | undefined,
): boolean {
  const validA = isValidDate(a)
  const validB = isValidDate(b)
  if (!validA && !validB) return true
  if (!validA || !validB) return false
  return a.getTime() === b.getTime()
}

export function toIsoDate(date: Date, timeZone?: string): string {
  if (!isValidDate(date)) return ''
  return toZonedDateTime(date, timeZone).toFormat('yyyy-MM-dd')
}

export function toIsoTime(
  date: Date,
  granularity: DateTimeGranularity = 'minute',
  timeZone?: string,
): string {
  if (!isValidDate(date)) return ''
  return toZonedDateTime(date, timeZone).toFormat(timeFormats[granularity])
}

export function toIsoDateTime(
  date: Date,
  granularity: DateTimeGranularity = 'minute',
  timeZone?: string,
): string {
  if (!isValidDate(date)) return ''
  return toZonedDateTime(date, timeZone).toFormat(dateTimeFormats[granularity])
}

export function fromIsoDate(
  isoDate: string,
  baseDate?: Date | null,
  timeZone?: string,
): Date | null {
  const zone = resolveZone(timeZone)
  const parsed = DateTime.fromISO(isoDate, { zone })
  if (!parsed.isValid) return null
  if (isValidDate(baseDate)) {
    const base = DateTime.fromJSDate(baseDate, { zone })
    return parsed
      .set({
        hour: base.hour,
        minute: base.minute,
        second: base.second,
        millisecond: base.millisecond,
      })
      .toJSDate()
  }
  return parsed.startOf('day').toJSDate()
}

export function fromIsoTime(
  isoTime: string,
  baseDate: Date | null | undefined,
  timeZone?: string,
): Date | null {
  const parts = isoTime.split(':').map(Number)
  if (parts.length < 1 || parts.some((n) => Number.isNaN(n))) return null
  const [hour, minute = 0, second = 0] = parts
  const zone = resolveZone(timeZone)
  const base = isValidDate(baseDate)
    ? DateTime.fromJSDate(baseDate, { zone })
    : DateTime.fromJSDate(getUiNow(), { zone }).startOf('day')
  const next = base.set({ hour, minute, second, millisecond: 0 })
  return next.isValid ? next.toJSDate() : null
}

export function fromIsoDateTime(
  isoDateTime: string,
  timeZone?: string,
): Date | null {
  if (!isoDateTime) return null
  const zone = resolveZone(timeZone)
  const parsed = DateTime.fromISO(isoDateTime, { zone })
  return parsed.isValid ? parsed.toJSDate() : null
}

export function getTimeZoneShortName(
  date: Date | null | undefined,
  timeZone?: string,
  locale?: string,
): string {
  const zone = timeZone ?? getUiTimeZone()
  const target = isValidDate(date) ? date : getUiNow()
  try {
    const parts = new Intl.DateTimeFormat(locale, {
      timeZone: zone,
      timeZoneName: 'short',
    }).formatToParts(target)
    return parts.find((p) => p.type === 'timeZoneName')?.value ?? zone ?? ''
  } catch {
    return zone ?? ''
  }
}

export function resolveNativePicker(
  nativeOnTouch: NativeOnTouch,
  density: UiFieldDensity | undefined,
  isGlobalTouch: boolean,
): boolean {
  if (typeof nativeOnTouch === 'boolean') return nativeOnTouch
  return density === 'touch' || (density === undefined && isGlobalTouch)
}
