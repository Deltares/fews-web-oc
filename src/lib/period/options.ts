import { Duration, type DurationLikeObject } from 'luxon'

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

/** "Last week", or "All" without a duration */
export function formatPeriodTitle(
  duration: DurationLikeObject | null,
  t: (key: string, named?: Record<string, unknown>) => string,
  locale: string,
): string {
  if (duration === null) return t('periodFilter.all')
  // Without 1's
  const human = Duration.fromObject(duration, { locale })
    .toHuman()
    .replace(/\b1 /g, '')
  return t('periodFilter.last', { duration: human })
}
