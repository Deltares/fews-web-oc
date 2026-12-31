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
  locale: string,
): string {
  if (duration === null) return t('periodFilter.all')
  // One of a unit has its own text, without the number: its first word differs
  // per unit in German ("Letzter Tag", "Letzte Woche", "Letztes Jahr")
  const [[unit, amount], ...more] = Object.entries(duration)
  if (amount === 1 && more.length === 0)
    return t(`periodFilter.lastOne.${unit}`)
  const human = Duration.fromObject(duration, { locale }).toHuman()
  return t('periodFilter.last', { duration: human })
}
