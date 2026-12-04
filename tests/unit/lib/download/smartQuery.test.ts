import { describe, expect, it } from 'vitest'
import { DateTime } from 'luxon'
import {
  bestSemanticMatches,
  findFormatSpans,
  findPeriodSpans,
  findPhraseSpans,
  findWordSpans,
  matchCandidates,
  parseDatePeriod,
  parseSmartQuery,
  splitPhrases,
} from '@/lib/download/smartQuery'

const now = DateTime.fromISO('2024-05-15T10:30:00', { zone: 'utc' })

describe('matchCandidates', () => {
  const candidates = [
    { item: 'H', terms: ['Water level', 'H.obs'] },
    { item: 'Q', terms: ['Discharge'] },
  ]

  it('matches whole phrases case-insensitively, including plurals', () => {
    expect(matchCandidates('Show water levels please', candidates)).toEqual([
      'H',
    ])
    expect(matchCandidates('discharge and WATER LEVEL', candidates)).toEqual([
      'H',
      'Q',
    ])
  })

  it('does not match partial words', () => {
    expect(matchCandidates('undischarged', candidates)).toEqual([])
  })
})

describe('parseDatePeriod', () => {
  it('parses relative periods', () => {
    const period = parseDatePeriod('last 3 days', now)
    expect(period?.startDate).toEqual(new Date('2024-05-12T00:00:00Z'))
    expect(period?.endDate).toEqual(new Date('2024-05-15T00:00:00Z'))
  })

  it('parses a date range', () => {
    const period = parseDatePeriod('from 2024-01-10 to 2024-02-01', now)
    expect(period?.startDate).toEqual(new Date('2024-01-10T00:00:00Z'))
    expect(period?.endDate).toEqual(new Date('2024-02-01T00:00:00Z'))
  })

  it('parses a month with year and a bare year', () => {
    expect(parseDatePeriod('January 2023', now)?.endDate).toEqual(
      new Date('2023-02-01T00:00:00Z'),
    )
    expect(parseDatePeriod('in 2022', now)?.startDate).toEqual(
      new Date('2022-01-01T00:00:00Z'),
    )
  })

  it('uses the previous year for a month in the future', () => {
    expect(parseDatePeriod('december', now)?.startDate).toEqual(
      new Date('2023-12-01T00:00:00Z'),
    )
  })

  it('returns undefined without a period', () => {
    expect(parseDatePeriod('water level', now)).toBeUndefined()
  })
})

describe('splitPhrases', () => {
  it('splits on separators and filler words', () => {
    expect(splitPhrases('rainfall in the Kimberley, and Perth')).toEqual([
      'rainfall',
      'Kimberley',
      'Perth',
    ])
  })
})

describe('bestSemanticMatches', () => {
  const unit = (...values: number[]) => Float32Array.from(values)

  it('picks the best entry per phrase above the threshold', () => {
    const entries = [unit(1, 0), unit(0, 1), unit(0.6, 0.8)]
    expect(bestSemanticMatches([unit(1, 0)], entries, 0.5)).toEqual([0])
    expect(bestSemanticMatches([unit(1, 0), unit(0, 1)], entries, 0.5)).toEqual(
      [0, 1],
    )
  })

  it('ignores phrases that stay below the threshold', () => {
    expect(
      bestSemanticMatches([unit(0.5, 0.5)], [unit(1, 0), unit(0, 1)], 0.9),
    ).toEqual([])
  })
})

describe('parseSmartQuery', () => {
  it('finds the words behind a match', () => {
    const text = 'Rainfall in NSW yesterday as json'
    expect(findWordSpans(text, ['Rainfall Total'])).toEqual([
      { index: 0, length: 8 },
    ])
    expect(findPhraseSpans(text, ['nsw'])).toEqual([{ index: 12, length: 3 }])
    expect(findPeriodSpans(text)).toEqual([{ index: 16, length: 9 }])
    expect(findFormatSpans(text)).toEqual([{ index: 29, length: 4 }])
  })

  it('combines parameters, locations and period', () => {
    const result = parseSmartQuery(
      'Discharge at Lobith since 2024-05-01',
      [{ item: 'Q', terms: ['Discharge'] }],
      [
        { item: 'LOBH', terms: ['Lobith'] },
        { item: 'BOR', terms: ['Borgharen'] },
      ],
      now,
    )
    expect(result.parameters).toEqual(['Q'])
    expect(result.locations).toEqual(['LOBH'])
    expect(result.startDate).toEqual(new Date('2024-05-01T00:00:00Z'))
    expect(result.endDate).toEqual(now.toJSDate())
  })

  it('matches a parameter by word and reads the format', () => {
    const result = parseSmartQuery(
      'rainfall nsw yesterday json',
      [
        { item: 'P', terms: ['Rainfall Total'] },
        { item: 'Q', terms: ['Discharge'] },
      ],
      [],
      now,
    )
    expect(result.parameters).toEqual(['P'])
    expect(result.format).toBe('json')
    expect(result.startDate).toBeDefined()
  })
})
