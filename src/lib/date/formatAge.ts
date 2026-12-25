const MINUTE_MS = 60_000
const HOUR_MS = 3_600_000
const DAY_MS = 86_400_000
const HOURS_BEFORE_DAYS = 72

/** `count` selects the plural form and fills `{count}` in the text */
export type AgeTranslate = (key: string, count: number) => string

/** The age of a time, such as "26 h old"; nothing for a time in the future */
export function formatAge(
  value: string,
  now: Date,
  t: AgeTranslate,
): string | undefined {
  const age = now.getTime() - Date.parse(value)
  if (Number.isNaN(age) || age < 0) return undefined

  if (age < MINUTE_MS) return t('reports.age.lessThanMinute', 0)
  if (age < HOUR_MS) {
    return t('reports.age.minutes', Math.floor(age / MINUTE_MS))
  }
  if (age < HOURS_BEFORE_DAYS * HOUR_MS) {
    return t('reports.age.hours', Math.floor(age / HOUR_MS))
  }
  return t('reports.age.days', Math.floor(age / DAY_MS))
}
