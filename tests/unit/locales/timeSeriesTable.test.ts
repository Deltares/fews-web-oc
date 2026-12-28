import { describe, expect, it } from 'vite-plus/test'
import en from '@/locales/en.json'
import de from '@/locales/de.json'

// The texts of the time series table: the same in both languages, and none
// that the table does not use

const sources = Object.values(
  import.meta.glob<string>('/src/components/table/*.{vue,ts}', {
    query: '?raw',
    import: 'default',
    eager: true,
  }),
).join('\n')

function keys(messages: object, prefix = ''): string[] {
  return Object.entries(messages).flatMap(([key, value]) =>
    typeof value === 'object' && value !== null
      ? keys(value, `${prefix}${key}.`)
      : [`${prefix}${key}`],
  )
}

describe('time series table translations', () => {
  it('has the same texts in English and German', () => {
    expect(keys(de.timeSeriesTable)).toEqual(keys(en.timeSeriesTable))
  })

  it.each(keys(en.timeSeriesTable))('uses %s', (key) => {
    expect(sources).toContain(`'timeSeriesTable.${key}'`)
  })
})
