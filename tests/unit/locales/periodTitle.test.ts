import { describe, expect, it } from 'vite-plus/test'
import { createI18n } from 'vue-i18n'
import en from '@/locales/en.json'
import de from '@/locales/de.json'
import { formatPeriodTitle, relativePeriodOptions } from '@/lib/period/options'

// An organisation's own language, with only the text the titles had before
const nl = { periodFilter: { all: 'Alles', last: 'Laatste {duration}' } }
const nlWithDay = {
  periodFilter: { ...nl.periodFilter, lastOne: { days: 'Afgelopen dag' } },
}

const i18n = createI18n({
  legacy: false,
  locale: 'en',
  fallbackLocale: 'en',
  messages: { en, de, nl, 'nl-BE': nlWithDay },
})

function titles(
  locale: 'en' | 'de' | 'nl' | 'nl-BE',
  durations: Parameters<typeof formatPeriodTitle>[0][],
): string[] {
  i18n.global.locale.value = locale
  return durations.map((duration) =>
    formatPeriodTitle(duration, i18n.global.t, i18n.global.te, locale),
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

  it('keeps the own text of a language without a text for one', () => {
    expect(titles('nl', options)).toEqual([
      'Laatste 2 uur',
      'Laatste 8 uur',
      'Laatste dag',
      'Laatste week',
      'Laatste maand',
      'Laatste jaar',
      'Alles',
    ])
  })

  it('uses the texts for one that such a language does have', () => {
    expect(titles('nl-BE', [{ days: 1 }, { weeks: 1 }])).toEqual([
      'Afgelopen dag',
      'Laatste week',
    ])
  })
})
