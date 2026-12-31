import { Duration } from 'luxon'

/** The periods back from now that a list of runs can be asked for */
export const relativePeriodOptions = (
  [
    { id: '-2h', duration: { hours: 2 } },
    { id: '-8h', duration: { hours: 8 } },
    { id: '-1d', duration: { days: 1 } },
    { id: '-1w', duration: { weeks: 1 } },
    { id: '-1m', duration: { months: 1 } },
    { id: '-1y', duration: { years: 1 } },
    { id: 'all', duration: null },
  ] as const
).map((option) => ({
  ...option,
  numSecondsBack: option.duration
    ? Duration.fromObject(option.duration).as('seconds')
    : null,
}))

export type RelativePeriodOption = (typeof relativePeriodOptions)[number]

/** A duration with a text in `periodFilter.lastOne` for one of each unit */
type PeriodDuration = Partial<
  Record<'hours' | 'days' | 'weeks' | 'months' | 'years', number>
>

/** "Last week", "Last 3 days", or "All" without a duration */
export function formatPeriodTitle(
  duration: PeriodDuration | null,
  t: (key: string, named?: Record<string, unknown>) => string,
  te: (key: string, locale: string) => boolean,
  locale: string,
): string {
  if (duration === null) return t('periodFilter.all')
  // One of a unit has its own text, without the number: its first word differs
  // per unit in German ("Letzter Tag", "Letzte Woche", "Letztes Jahr")
  const [[unit, amount], ...more] = Object.entries(duration)
  const oneKey = `periodFilter.lastOne.${unit}`
  // Asked with the locale, `te` does not look in English: an organisation's own
  // language without these texts keeps its `periodFilter.last`
  if (amount === 1 && more.length === 0 && te(oneKey, locale)) return t(oneKey)
  // Without 1's
  const human = Duration.fromObject(duration, { locale })
    .toHuman()
    .replace(/\b1 /g, '')
  return t('periodFilter.last', { duration: human })
}
