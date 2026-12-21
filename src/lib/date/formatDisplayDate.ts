import { i18n } from '@/plugins/i18n'
import {
  displayDateFormats,
  getDateFormatter,
  type DisplayDateFormat,
} from './formats'
import { getDisplayTimeZone } from './timeZone'

export function formatDisplayDate(
  value: Date | number | string | null | undefined,
  key: DisplayDateFormat,
  locale = i18n.global.locale.value,
): string {
  if (value == null) return '—'
  const date = typeof value === 'string' ? new Date(value) : value
  if (!Number.isFinite(Number(date))) return 'Invalid Date'
  return getDateFormatter(
    displayDateFormats[key],
    locale,
    getDisplayTimeZone(),
  ).format(date)
}
