import { systemTimeAuthority } from '@/services/system-time'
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
  return text.replace(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`)
}

function containsPhrase(text: string, phrase: string): boolean {
  if (phrase.length < 2) return false
  const pattern = new RegExp(
    String.raw`(^|\s)${escapeRegExp(phrase)}(s|es)?(?=\s|$)`,
  )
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

export interface TextSpan {
  index: number
  length: number
}

// Words of the original text with their normalized form and position.
function textTokens(text: string) {
  return [...text.matchAll(/[^\s,;.!?]+/g)].flatMap((match) =>
    normalize(match[0])
      .split(' ')
      .filter(Boolean)
      .map((norm) => ({
        norm,
        index: match.index!,
        end: match.index! + match[0].length,
      })),
  )
}

const sameWord = (word: string, target: string) =>
  word === target || word === `${target}s` || word === `${target}es`

/** Where each phrase occurs in the text, as spans over the original text. */
export function findPhraseSpans(text: string, phrases: string[]): TextSpan[] {
  const tokens = textTokens(text)
  const spans: TextSpan[] = []
  for (const phrase of phrases) {
    const words = normalize(phrase).split(' ').filter(Boolean)
    if (words.length === 0 || normalize(phrase).length < 2) continue
    for (let i = 0; i + words.length <= tokens.length; i++) {
      if (words.every((word, j) => sameWord(tokens[i + j].norm, word))) {
        const index = tokens[i].index
        spans.push({ index, length: tokens[i + words.length - 1].end - index })
      }
    }
  }
  return spans
}

/** Where meaningful words shared with the terms occur, see matchCandidatesByWord. */
export function findWordSpans(text: string, terms: string[]): TextSpan[] {
  const words = new Set(
    terms
      .flatMap((term) => normalize(term).split(' '))
      .filter((word) => word.length >= 4 && !IGNORED_WORDS.has(word)),
  )
  return textTokens(text)
    .filter(
      (token) =>
        token.norm.length >= 4 &&
        !IGNORED_WORDS.has(token.norm) &&
        (words.has(token.norm) || words.has(token.norm.replace(/(e?s)$/, ''))),
    )
    .map((token) => ({ index: token.index, length: token.end - token.index }))
}

// An optional amount, e.g. the "3 " in "last 3 days".
const RELATIVE_PERIOD = String.raw`\b(?:last|past|previous)\s+(?:(\d+|a|one)\s*)?(hour|day|week|month|year)s?\b`
const ISO_DATE = String.raw`\b\d{4}-\d{2}-\d{2}(?:[t\s]\d{2}:\d{2})?\b`
const MONTH_YEAR = String.raw`\b(${MONTHS.join('|')})(?:\s+(\d{4}))?\b`

const PERIOD_PATTERN = new RegExp(
  [
    RELATIVE_PERIOD,
    String.raw`\byesterday\b`,
    String.raw`\btoday\b`,
    ISO_DATE,
    String.raw`\b(?:since|from)\b`,
    MONTH_YEAR,
    String.raw`\b(?:19|20)\d{2}\b`,
  ].join('|'),
  'gi',
)

export function findPeriodSpans(text: string): TextSpan[] {
  return [...text.matchAll(PERIOD_PATTERN)].map((match) => ({
    index: match.index!,
    length: match[0].length,
  }))
}

export function findFormatSpans(text: string): TextSpan[] {
  return [
    ...text.matchAll(
      new RegExp(String.raw`\b(?:${FILE_FORMATS.join('|')})\b`, 'gi'),
    ),
  ].map((match) => ({ index: match.index!, length: match[0].length }))
}

export function parseFormat(text: string): string | undefined {
  const words = new Set(normalize(text).split(' '))
  return FILE_FORMATS.find((format) => words.has(format))
}

function parseIso(text: string, now: DateTime): DateTime | undefined {
  const iso = DateTime.fromISO(text, { zone: now.zone })
  return iso.isValid ? iso : undefined
}

interface Period {
  startDate: Date
  endDate: Date
}

function toPeriod(start: DateTime, end: DateTime): Period {
  return { startDate: start.toJSDate(), endDate: end.toJSDate() }
}

// "last 3 days", "past week"
function parseRelativePeriod(text: string, now: DateTime): Period | undefined {
  const match = new RegExp(RELATIVE_PERIOD).exec(text)
  if (!match) return undefined
  const [, count, unitName] = match
  const amount =
    count === undefined || count === 'a' || count === 'one' ? 1 : Number(count)
  const unit = UNITS[unitName]
  const end = unit === 'hours' ? now : now.startOf('day')
  return toPeriod(end.minus({ [unit]: amount }), end)
}

// "yesterday", "today"
function parseNamedDay(text: string, now: DateTime): Period | undefined {
  const today = now.startOf('day')
  if (/\byesterday\b/.test(text)) {
    return toPeriod(today.minus({ days: 1 }), today)
  }
  if (/\btoday\b/.test(text)) {
    return toPeriod(today, today.plus({ days: 1 }))
  }
  return undefined
}

// "since <date>", "<date> to <date>", "<date>"
function parseExplicitDates(text: string, now: DateTime): Period | undefined {
  const dates = [...text.matchAll(new RegExp(ISO_DATE, 'g'))]
    .map((match) => parseIso(match[0].replace(' ', 'T'), now))
    .filter((date): date is DateTime => date !== undefined)
    .toSorted((a, b) => a.toMillis() - b.toMillis())
  if (dates.length === 0) return undefined
  const [first, second] = dates
  if (second) return toPeriod(first, second)
  if (/\b(since|from|after)\b/.test(text)) return toPeriod(first, now)
  const day = first.startOf('day')
  return toPeriod(day, day.plus({ days: 1 }))
}

// "<month> [year]"
function parseMonth(text: string, now: DateTime): Period | undefined {
  const match = new RegExp(MONTH_YEAR).exec(text)
  if (!match) return undefined
  const [, monthName, yearText] = match
  const month = MONTHS.indexOf(monthName) + 1
  let year = yearText ? Number(yearText) : now.year
  if (!yearText && month > now.month) year -= 1
  const start = DateTime.fromObject({ year, month, day: 1 }, { zone: now.zone })
  return toPeriod(start, start.plus({ months: 1 }))
}

// "<year>"
function parseYear(text: string, now: DateTime): Period | undefined {
  const match = /\b(19|20)\d{2}\b/.exec(text)
  if (!match) return undefined
  const start = DateTime.fromObject(
    { year: Number(match[0]), month: 1, day: 1 },
    { zone: now.zone },
  )
  return toPeriod(start, start.plus({ years: 1 }))
}

/** "Today" and "last week" count from the FEWS time */
function fewsNow(): DateTime {
  return DateTime.fromJSDate(systemTimeAuthority.now())
}

/**
 * Extracts a period from free text. Supports "last 3 days", "yesterday",
 * "today", "since <date>", "<date> to <date>", "<month> [year]" and "<year>".
 */
export function parseDatePeriod(
  text: string,
  now: DateTime = fewsNow(),
): Period | undefined {
  const normalized = normalize(text)
  return (
    parseRelativePeriod(normalized, now) ??
    parseNamedDay(normalized, now) ??
    parseExplicitDates(normalized, now) ??
    parseMonth(normalized, now) ??
    parseYear(normalized, now)
  )
}

export function parseSmartQuery<T, L>(
  text: string,
  parameterCandidates: SmartQueryCandidate<T>[],
  locationCandidates: SmartQueryCandidate<L>[],
  now: DateTime = fewsNow(),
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
  return [...matched].toSorted((a, b) => a - b)
}
