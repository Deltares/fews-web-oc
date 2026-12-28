import { formatDuration } from '@/lib/time/duration'
import { formatRecentTime, formatShortTime } from '@/lib/time/dataInfo'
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
  const { noPicture, kind, isWarning, timeZero } = notice
  const name = shorten(notice.name)
  if (noPicture) {
    const { edge } = noPicture
    const time = formatShortTime(noPicture.time, now, locale, true)
    const flag = t('runNotice.noPicture')
    const long = t(`runNotice.${edge}`, { time })
    const short = t(`runNotice.${edge}Short`, { time })
    return [`: ${long}`, ` · ${short}`, ''].map((text) => ({
      flag,
      isWarning: true,
      text,
    }))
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
  const short = timeZero && ` ${formatRecentTime(timeZero, now, locale)}`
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
  text: string
  shortFlag: string
  shortText: string
  /** It changes by itself, so it is not said again each time */
  age?: string
  /** Why there is no picture at this time */
  noPicture?: string
}

/** Only for a run that is a warning */
export function getRunPlate(
  notice: RunNotice,
  context: TextContext,
  time: Date | undefined,
): RunPlate | undefined {
  const { kind, isWarning, workflow, noPicture } = notice
  const name = shorten(notice.name)
  if (!kind || !isWarning) return undefined
  const { now, locale, t } = context
  const t0 = getT0(getRunDate(notice, context))
  const isWhatIf = kind === 'whatIf'
  const format = (date: Date) => formatShortTime(date, now, locale, true)
  return {
    flag: t(isWhatIf ? 'runNotice.whatIf' : 'runNotice.notCurrentRun'),
    text: after(isWhatIf ? name : workflow, t0),
    shortFlag: t(isWhatIf ? 'runNotice.whatIf' : 'runNotice.notCurrent'),
    shortText: after(t0),
    age: getRunAge(notice, context),
    noPicture:
      noPicture && time
        ? t(`runNotice.noPictureAt.${noPicture.edge}`, {
            time: format(time),
            edge: format(noPicture.time),
          })
        : undefined,
  }
}
