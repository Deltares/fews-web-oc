import type { DisplayRun } from '@/lib/runs/displayRuns'
import type {
  ChartSummary,
  LevelFact,
  SeriesSummary,
  ValueAt,
  ValuesSummary,
} from './chartSummary'

type Translate = {
  (key: string, plural: number): string
  (key: string, named?: Record<string, unknown>, plural?: number): string
}

export interface ChartWords {
  t: Translate
  /** "1 Jan, 18:00" */
  formatTime: (time: number | Date) => string
  formatT0: (t0: Date) => string
  formatDuration: (duration: number) => string
  /** The name of the view with all values, when the chart has them there */
  tableView?: string
}

const KEY = 'charts.inWords'

/** Without the spaces and full stops of parts that are not there */
const join = (parts: (string | undefined)[], separator: string) =>
  parts.filter(Boolean).join(separator)

const endSentence = (text: string) => (/[.!?…]$/.test(text) ? text : `${text}.`)

function getRunTexts(
  run: DisplayRun,
  { isShort, runText }: SeriesSummary,
  { t, formatT0 }: ChartWords,
): string[] {
  if (runText === 'none') return []
  const isAll = runText === 'all' && !isShort
  const status = run.isCurrent ? 'current' : 'notCurrent'
  return [
    isAll ? run.name : '',
    run.isWhatIf ? t('runNotice.whatIf') : '',
    t('runLine.t0', { date: formatT0(run.t0) }),
    run.isCurrent === undefined || !isAll ? '' : t(`${KEY}.${status}`),
  ]
}

/** "Q [m3/s], Example model, T0 29 Dec, 12:00, current" */
function getTitle(series: SeriesSummary, words: ChartWords): string {
  const { name, unit, run } = series
  const hasUnit =
    !unit || name.includes(`[${unit}]`) || name.includes(`(${unit})`)
  return join(
    [
      hasUnit ? name : `${name} [${unit}]`,
      ...(run ? getRunTexts(run, series, words) : []),
    ],
    ', ',
  )
}

/** Each of these stands by itself: none is a part of the next one */
function getValueTexts(
  values: ValuesSummary,
  format: (value: number) => string,
  { t, formatTime }: ChartWords,
): (string | undefined)[] {
  const { single, equal, now, last, total, highest, earlier } = values
  const say = (key: string, value: ValueAt) =>
    t(`${KEY}.${key}`, {
      value: format(value.value),
      time: formatTime(value.time),
    })
  const amount = (key: string, value: number | undefined) =>
    value === undefined
      ? undefined
      : t(`${KEY}.${key}`, { value: format(value) })
  let highestKey = values.isPerStep ? 'highestStep' : 'highest'
  if (values.isAbout) highestKey += 'About'
  const end = values.noneAfter === undefined ? 'atEnd' : 'atLastValue'
  return [
    single && say('single', single),
    amount('equal', equal),
    amount('now', now),
    last && say('last', last),
    amount('total', total),
    highest && say(highestKey, highest),
    values.trend && t(`${KEY}.${end}.${values.trend}`),
    earlier && say('earlier', earlier),
    values.hasGaps ? t('charts.passages.gaps') : undefined,
    values.noneBefore === undefined || single
      ? undefined
      : t('charts.passages.valuesFrom', {
          time: formatTime(values.noneBefore),
        }),
    // The last value has its time already
    values.noneAfter === undefined || last || single
      ? undefined
      : t('charts.passages.valuesUntil', {
          time: formatTime(values.noneAfter),
        }),
  ]
}

function getValuesText(
  { values, digits }: SeriesSummary,
  words: ChartWords,
): string | undefined {
  if (!values) return undefined
  const { part } = values
  const facts = join(
    getValueTexts(values, (value) => value.toFixed(digits), words),
    ', ',
  )
  const from = part.type === 'forecast' ? part.from : undefined
  return from === undefined
    ? words.t(`${KEY}.part.${part.type}`, { facts })
    : words.t(`${KEY}.part.forecastFrom`, {
        facts,
        time: words.formatTime(from),
      })
}

function getLevelText(fact: LevelFact, { t, formatTime }: ChartWords): string {
  const level = fact.name ? `${fact.name} (${fact.text})` : fact.text
  if (fact.type === 'stays') return t(`${KEY}.levels.stays`, { level })
  const { from, until, isOpen, isUntilPeriodEnd, isAgain } = fact
  let key = 'until'
  if (isAgain) key = isOpen ? 'againAtEnd' : 'again'
  else if (isOpen) key = isUntilPeriodEnd ? 'open' : 'untilLastValue'
  return t(`${KEY}.levels.${fact.type}.${key}`, {
    level,
    from: formatTime(from),
    until: formatTime(until),
  })
}

function getSeriesText(series: SeriesSummary, words: ChartWords): string {
  const { problem, levels } = series
  const title = getTitle(series, words)
  if (problem) return words.t(`${KEY}.problem.${problem}`, { series: title })
  return [
    endSentence(title),
    getValuesText(series, words),
    ...levels.map((fact) => getLevelText(fact, words)),
  ].join(' ')
}

/**
 * What a chart shows in a few sentences, for who cannot see it. Each sentence or
 * part between commas is a whole message, so each language has its own order.
 * Empty for a chart without series that can be put in words.
 */
export function getChartInWords(
  summary: ChartSummary,
  words: ChartWords,
): string {
  const { t, formatTime, formatDuration, tableView } = words
  const { state, series, more, moreWithLevels } = summary
  const { noCrossing, notCompared } = summary
  if (state !== 'ready') return t(`${KEY}.${state}`)
  if (series.length === 0) return ''
  const [start, end] = summary.period ?? []
  return join(
    [
      ...series.map((one) => getSeriesText(one, words)),
      more > 0 ? t(`${KEY}.more`, more) : undefined,
      moreWithLevels > 0
        ? t(`${KEY}.moreWithLevels`, moreWithLevels)
        : undefined,
      noCrossing && t(`${KEY}.noCrossing.${noCrossing}`),
      notCompared > 0 ? t(`${KEY}.notCompared`, notCompared) : undefined,
      summary.imprecision
        ? t(`${KEY}.imprecise`, {
            duration: formatDuration(summary.imprecision),
          })
        : undefined,
      start && end
        ? t(`${KEY}.period`, { start: formatTime(start), end: formatTime(end) })
        : undefined,
      tableView ? t(`${KEY}.table`, { view: tableView }) : undefined,
    ],
    ' ',
  )
}
