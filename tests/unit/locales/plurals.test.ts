import { describe, expect, it } from 'vite-plus/test'
import { createI18n } from 'vue-i18n'
import en from '@/locales/en.json'
import de from '@/locales/de.json'

const i18n = createI18n({ legacy: false, locale: 'en', messages: { en, de } })

/** The text for 0, 1 and 2, as the components ask for it: with `count` */
function counted(locale: 'en' | 'de', key: string): string[] {
  i18n.global.locale.value = locale
  return [0, 1, 2].map((count) => i18n.global.t(key, { count }, count))
}

describe('texts with a count', () => {
  it.each([
    ['timeSeriesTable.rowsSelected', 'rows selected', 'row selected'],
    ['timeSeriesTable.cellsSelected', 'cells selected', 'cell selected'],
    ['logDisplay.note.maxLines', 'lines allowed', 'line allowed'],
    ['download.hiddenSelected', 'locations are', 'location is'],
    ['download.basket.summary', 'data requests', 'data request ·'],
    ['sharedRequests.queryParameters', 'parameters', 'parameter'],
  ])('%s is singular for one only', (key, plural, singular) => {
    const [none, one, two] = counted('en', key)
    expect(none).toContain(plural)
    expect(one).toContain(singular)
    expect(one).not.toContain(plural)
    expect(two).toContain(plural)
  })

  it('has a German singular for series without a value', () => {
    expect(counted('de', 'charts.seriesWithoutValue')).toEqual([
      '0 Reihen ohne Wert',
      '1 Reihe ohne Wert',
      '2 Reihen ohne Wert',
    ])
  })
})
