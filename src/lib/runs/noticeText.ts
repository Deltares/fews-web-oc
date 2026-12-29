import { formatDuration } from '@/lib/time/duration'
import { formatShortTime } from '@/lib/time/dataInfo'
import type { MissingRun } from './missingRun'
import type { RunNotice } from './shownRun'

type Translate = (key: string, named?: Record<string, unknown>) => string

/** A line about the data, with what has to stand out in front of it */
export interface DataText {
  /** Such as the letter of a kept picture */
  prefix?: string
  /** A word in front */
  flag?: string
  /** The word has the icon and the colour of a warning */
  isWarning?: boolean
  text: string
}

export interface TextContext {
  now: Date
  locale: string
  t: Translate
}

/** A description can be a whole story; the side panel has all of it */
const MAX_NAME_LENGTH = 48
function shorten(name: string | undefined): string | undefined {
  return name && name.length > MAX_NAME_LENGTH
    ? `${name.slice(0, MAX_NAME_LENGTH - 1).trimEnd()}…`
    : name
}

const join = (...parts: (string | undefined)[]) =>
  parts.filter(Boolean).join(' · ')
/** What follows the word in front */
const after = (...parts: (string | undefined)[]) => {
  const text = join(...parts)
  return text && ` · ${text}`
}

/** "22 h", undefined for a T0 that is still to come */
export function getRunAge(
  notice: RunNotice,
  { now, t }: TextContext,
): string | undefined {
  const age = notice.timeZero && now.getTime() - notice.timeZero.getTime()
  return age !== undefined && age >= 0
    ? t('timeControl.age.old', { age: formatDuration(age) })
    : undefined
}

/** With the date, as it is not the run of today that one expects */
function getRunDate(
  { timeZero }: RunNotice,
  { now, locale }: TextContext,
): string | undefined {
  return timeZero && formatShortTime(timeZero, now, locale, true)
}

const getT0 = (date: string | undefined) => date && `T0 ${date}`

/** The line under the map, from long to short */
export function getRunLine(
  notice: RunNotice,
  context: TextContext,
): DataText[] {
  const { now, locale, t } = context
  const { outside, kind, isWarning, timeZero } = notice
  const name = shorten(notice.name)
  if (outside) {
    const { edge } = outside
    const time = formatShortTime(outside.time, now, locale, true)
    const long = t(`runNotice.${edge}`, { time })
    const short = t(`runNotice.${edge}Short`, { time })
    const flag = t('runNotice.outsideShort')
    return [
      { flag: t('runNotice.outside'), text: `: ${long}` },
      { flag, text: ` · ${short}` },
      { flag, text: '' },
    ].map((line) => ({ ...line, isWarning: true }))
  }

  const date = getRunDate(notice, context)
  const age = getRunAge(notice, context)
  // Not (yet) known whether it is the current run
  if (!kind) {
    const texts = [join(getT0(date), age), join(getT0(date))]
    return [...new Set(texts)].filter(Boolean).map((text) => ({ text }))
  }

  const flag = t(`runNotice.${kind}`)
  const texts = [
    after(name, getT0(date), age),
    after(name, getT0(date)),
    after(getT0(date)),
    after(date),
  ]
  const word = kind === 'nonCurrent' ? t('runNotice.oldRun') : flag
  // With the date when it is not of today, or it would read as today
  const short = timeZero && ` ${formatShortTime(timeZero, now, locale)}`
  return [
    ...[...new Set(texts)].map((text) => ({ flag, isWarning, text })),
    ...[...new Set([short ?? '', ''])].map((text) => ({
      flag: word,
      isWarning,
      text,
    })),
  ]
}

/** One line on top of the legend, also in a picture of the map */
export function getLegendRun(
  notice: RunNotice,
  context: TextContext,
  withAge = false,
): DataText | undefined {
  const { kind, isWarning } = notice
  const name = shorten(notice.name)
  if (!kind) return undefined
  const date = getRunDate(notice, context)
  const age = withAge ? getRunAge(notice, context) : undefined
  return {
    flag: context.t(`runNotice.${kind}`),
    isWarning,
    text: after(name, getT0(date), age),
  }
}

/** The plate at the top of the map, long and for a narrow map */
export interface RunPlate {
  flag: string
  shortFlag: string
  /** Of the workflow, or of a what-if run; the map can cut it off */
  name?: string
  /** " · T0 …" */
  t0: string
  /** It changes by itself, so it is not said again each time */
  age?: string
  /** What is said when the plate appears, with the whole name */
  spoken: string
  /** That the time is outside the run, long and short */
  outside?: { text: string; shortText: string }
  /** Nothing to warn of: the map shows the current run */
  isNote?: boolean
}

/** Only for a run that is a warning */
export function getRunPlate(
  notice: RunNotice,
  context: TextContext,
): RunPlate | undefined {
  const { kind, isWarning, workflow, outside } = notice
  if (!kind || !isWarning) return undefined
  const { t } = context
  const isWhatIf = kind === 'whatIf'
  const flag = t(isWhatIf ? 'runNotice.whatIf' : 'runNotice.notCurrentRun')
  const name = isWhatIf ? notice.name : workflow
  const t0 = after(getT0(getRunDate(notice, context)))
  return {
    flag,
    shortFlag: t(isWhatIf ? 'runNotice.whatIf' : 'runNotice.notCurrent'),
    name,
    t0,
    age: getRunAge(notice, context),
    spoken: `${flag}${after(name)}${t0}`,
    outside: outside && getOutsideTexts(outside, context),
  }
}

/**
 * That the map shows the current run in place of the chosen one, and why.
 * Undefined while that is not clear yet
 */
export function getMissingRunPlate(
  { reason, run }: MissingRun,
  workflow: string | undefined,
  { now, locale, t }: TextContext,
): RunPlate | undefined {
  if (reason === 'loading') return undefined
  const flag = t('runNotice.showsCurrent')
  const timeZero = run && new Date(run.timeZeroTimestamp)
  const date = timeZero && formatShortTime(timeZero, now, locale, true)
  const t0 = after(t(`runNotice.missing.${reason}`, { run: getT0(date) ?? '' }))
  return {
    flag,
    shortFlag: t('runNotice.current'),
    name: workflow,
    t0,
    spoken: `${flag}${after(workflow)}${t0}`,
    isNote: true,
  }
}

function getOutsideTexts(
  { edge, time }: NonNullable<RunNotice['outside']>,
  { now, locale, t }: TextContext,
): RunPlate['outside'] {
  const named = { time: formatShortTime(time, now, locale, true) }
  const long = t(`runNotice.${edge}`, named)
  return {
    text: `${t('runNotice.outside')}: ${long}`,
    shortText: t(
      edge === 'ends' ? 'runNotice.runEnds' : 'runNotice.runStarts',
      named,
    ),
  }
}
