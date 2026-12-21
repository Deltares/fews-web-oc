import { useI18n } from 'vue-i18n'
import { getDisplayTimeZone } from '@/lib/date/timeZone'
import { getDateFormatter, type DisplayDateFormat } from '@/lib/date/formats'

/**
 * Like `d` of `useI18n`, but formats dates in the display time zone of the
 * `ui.timeZone` user setting.
 */
export function useDisplayDateFormat() {
  const { d: i18nDate, locale, fallbackLocale, getDateTimeFormat } = useI18n()

  function getFormatter(
    key: DisplayDateFormat,
  ): Intl.DateTimeFormat | undefined {
    const timeZone = getDisplayTimeZone()
    const locales = [locale.value]
    if (typeof fallbackLocale.value === 'string') {
      locales.push(fallbackLocale.value)
    }
    for (const targetLocale of locales) {
      const formats = getDateTimeFormat(targetLocale) as Record<
        string,
        Intl.DateTimeFormatOptions | undefined
      >
      const options = formats[key]
      if (!options) continue
      return getDateFormatter(options, targetLocale, timeZone)
    }
  }

  function d(value: Date | number, key: DisplayDateFormat): string {
    const formatter = getFormatter(key)
    if (formatter) return formatter.format(value)
    return i18nDate(value, { key, timeZone: getDisplayTimeZone() })
  }

  return { d }
}
