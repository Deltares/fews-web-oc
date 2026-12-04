import { DateTime } from 'luxon'

export interface SmartQueryCandidate<T> {
  item: T
  terms: string[]
}

export interface SmartQueryResult<T, L> {
  parameters: T[]
  parametersByWord: boolean
  locations: L[]
  startDate?: Date
  endDate?: Date
  format?: string
}

const MONTHS = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
]

const UNITS: Record<string, 'hours' | 'days' | 'weeks' | 'months' | 'years'> = {
  hour: 'hours',
  day: 'days',
  week: 'weeks',
  month: 'months',
  year: 'years',
}

function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9:\-\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function containsPhrase(text: string, phrase: string): boolean {
  if (phrase.length < 2) return false
  const pattern = new RegExp(`(^|\\s)${escapeRegExp(phrase)}(s|es)?(?=\\s|$)`)
  return pattern.test(text)
}

export function matchCandidates<T>(
  text: string,
  candidates: SmartQueryCandidate<T>[],
): T[] {
  const normalizedText = normalize(text)
  return candidates
    .filter(({ terms }) =>
      terms.some((term) => containsPhrase(normalizedText, normalize(term))),
    )
    .map(({ item }) => item)
}

export const FILE_FORMATS = ['csv', 'ssv', 'json', 'xml']

const IGNORED_WORDS = new Set([
  ...FILE_FORMATS,
  'last',
  'past',
  'previous',
  'yesterday',
  'today',
  'since',
  'from',
  'with',
  'that',
  'this',
  'data',
  'download',
  'hour',
  'hours',
  'day',
  'days',
  'week',
  'weeks',
  'month',
  'months',
  'year',
  'years',
  ...MONTHS,
])

/**
 * Looser matching: a candidate matches when a meaningful word of the query is
 * also a word of one of its terms, e.g. "rainfall" finds "Rainfall Total".
 */
export function matchCandidatesByWord<T>(
  text: string,
  candidates: SmartQueryCandidate<T>[],
): T[] {
  const words = new Set(
    normalize(text)
      .split(' ')
      .filter((word) => word.length >= 4 && !IGNORED_WORDS.has(word)),
  )
  return candidates
    .filter(({ terms }) =>
      terms.some((term) =>
        normalize(term)
          .split(' ')
          .some((word) => words.has(word) || words.has(word.replace(/s$/, ''))),
      ),
    )
    .map(({ item }) => item)
}

export function parseFormat(text: string): string | undefined {
  const words = normalize(text).split(' ')
  return FILE_FORMATS.find((format) => words.includes(format))
}

function parseIso(text: string, now: DateTime): DateTime | undefined {
  const iso = DateTime.fromISO(text, { zone: now.zone })
  return iso.isValid ? iso : undefined
}

/**
 * Extracts a period from free text. Supports "last 3 days", "yesterday",
 * "today", "since <date>", "<date> to <date>", "<month> [year]" and "<year>".
 */
export function parseDatePeriod(
  text: string,
  now: DateTime = DateTime.now(),
): { startDate: Date; endDate: Date } | undefined {
  const normalized = normalize(text)
  const today = now.startOf('day')

  const relative = normalized.match(
    /\b(?:last|past|previous)\s+(\d+|a|one)?\s*(hour|day|week|month|year)s?\b/,
  )
  if (relative) {
    const amount =
      relative[1] === undefined || relative[1] === 'a' || relative[1] === 'one'
        ? 1
        : Number(relative[1])
    const unit = UNITS[relative[2]]
    const end = unit === 'hours' ? now : today
    return {
      startDate: end.minus({ [unit]: amount }).toJSDate(),
      endDate: end.toJSDate(),
    }
  }

  if (/\byesterday\b/.test(normalized)) {
    return {
      startDate: today.minus({ days: 1 }).toJSDate(),
      endDate: today.toJSDate(),
    }
  }
  if (/\btoday\b/.test(normalized)) {
    return {
      startDate: today.toJSDate(),
      endDate: today.plus({ days: 1 }).toJSDate(),
    }
  }

  const dates = [
    ...normalized.matchAll(/\b\d{4}-\d{2}-\d{2}(?:[t\s]\d{2}:\d{2})?\b/g),
  ]
    .map((match) => parseIso(match[0].replace(' ', 'T'), now))
    .filter((date): date is DateTime => date !== undefined)
  if (dates.length >= 2) {
    const [first, second] = dates.sort((a, b) => a.toMillis() - b.toMillis())
    return { startDate: first.toJSDate(), endDate: second.toJSDate() }
  }
  if (dates.length === 1) {
    const date = dates[0]
    return /\b(since|from|after)\b/.test(normalized)
      ? { startDate: date.toJSDate(), endDate: now.toJSDate() }
      : {
          startDate: date.startOf('day').toJSDate(),
          endDate: date.startOf('day').plus({ days: 1 }).toJSDate(),
        }
  }

  const monthMatch = normalized.match(
    new RegExp(`\\b(${MONTHS.join('|')})(?:\\s+(\\d{4}))?\\b`),
  )
  if (monthMatch) {
    const month = MONTHS.indexOf(monthMatch[1]) + 1
    let year = monthMatch[2] ? Number(monthMatch[2]) : now.year
    if (!monthMatch[2] && month > now.month) year -= 1
    const start = DateTime.fromObject(
      { year, month, day: 1 },
      { zone: now.zone },
    )
    return {
      startDate: start.toJSDate(),
      endDate: start.plus({ months: 1 }).toJSDate(),
    }
  }

  const yearMatch = normalized.match(/\b(19|20)\d{2}\b/)
  if (yearMatch) {
    const start = DateTime.fromObject(
      { year: Number(yearMatch[0]), month: 1, day: 1 },
      { zone: now.zone },
    )
    return {
      startDate: start.toJSDate(),
      endDate: start.plus({ years: 1 }).toJSDate(),
    }
  }
  return undefined
}

export function parseSmartQuery<T, L>(
  text: string,
  parameterCandidates: SmartQueryCandidate<T>[],
  locationCandidates: SmartQueryCandidate<L>[],
  now: DateTime = DateTime.now(),
): SmartQueryResult<T, L> {
  const period = parseDatePeriod(text, now)
  const exact = matchCandidates(text, parameterCandidates)
  return {
    parameters:
      exact.length > 0
        ? exact
        : matchCandidatesByWord(text, parameterCandidates),
    parametersByWord: exact.length === 0,
    locations: matchCandidates(text, locationCandidates),
    startDate: period?.startDate,
    endDate: period?.endDate,
    format: parseFormat(text),
  }
}

/** Splits a query into the separate things it asks for, e.g. "levels in TAS, last week". */
export function splitPhrases(text: string): string[] {
  return text
    .split(/[,;]|\b(?:and|in|at|for|of|from|to|with|the)\b/i)
    .map((phrase) => phrase.trim())
    .filter(
      (phrase) => phrase.length >= 2 && parseDatePeriod(phrase) === undefined,
    )
}

export function cosineSimilarity(a: Float32Array, b: Float32Array): number {
  let score = 0
  for (let i = 0; i < a.length; i++) score += a[i] * b[i]
  return score
}

/**
 * For every phrase, picks the entry with the highest similarity, if it reaches
 * the threshold. Vectors are expected to be normalized.
 */
export function bestSemanticMatches(
  phraseVectors: Float32Array[],
  entryVectors: Float32Array[],
  threshold: number,
): number[] {
  const matched = new Set<number>()
  for (const phrase of phraseVectors) {
    let best = -1
    let bestScore = threshold
    entryVectors.forEach((entry, index) => {
      const score = cosineSimilarity(phrase, entry)
      if (score >= bestScore) {
        best = index
        bestScore = score
      }
    })
    if (best >= 0) matched.add(best)
  }
  return [...matched].sort((a, b) => a - b)
}
