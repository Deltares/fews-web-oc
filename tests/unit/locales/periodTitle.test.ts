import { describe, expect, it } from 'vite-plus/test'
import { createI18n } from 'vue-i18n'
import en from '@/locales/en.json'
import de from '@/locales/de.json'
import { formatPeriodTitle, relativePeriodOptions } from '@/lib/period/options'

const i18n = createI18n({ legacy: false, locale: 'en', messages: { en, de } })

function titles(
  locale: 'en' | 'de',
  durations: Parameters<typeof formatPeriodTitle>[0][],
): string[] {
  i18n.global.locale.value = locale
  return durations.map((duration) =>
    formatPeriodTitle(duration, i18n.global.t, locale),
  )
}

describe('the title of a period back from now', () => {
  const options = relativePeriodOptions.map((option) => option.duration)
  const several = [
    { days: 3 },
    { weeks: 2 },
    { months: 2 },
    { years: 3 },
  ] as const

  it('is right in English', () => {
    expect(titles('en', options)).toEqual([
      'Last 2 hours',
      'Last 8 hours',
      'Last day',
      'Last week',
      'Last month',
      'Last year',
      'All',
    ])
    expect(titles('en', [{ hours: 1 }, ...several])).toEqual([
      'Last hour',
      'Last 3 days',
      'Last 2 weeks',
      'Last 2 months',
      'Last 3 years',
    ])
  })

  it('has the German ending of the unit', () => {
    expect(titles('de', options)).toEqual([
      'Letzte 2 Stunden',
      'Letzte 8 Stunden',
      'Letzter Tag',
      'Letzte Woche',
      'Letzter Monat',
      'Letztes Jahr',
      'Alle',
    ])
    expect(titles('de', [{ hours: 1 }, ...several])).toEqual([
      'Letzte Stunde',
      'Letzte 3 Tage',
      'Letzte 2 Wochen',
      'Letzte 2 Monate',
      'Letzte 3 Jahre',
    ])
  })
})
