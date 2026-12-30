import { getTimeZoneShortName } from '@/components/ui/date-time/conversion'
import { formatDisplayDate } from '@/lib/date/formatDisplayDate'
import { getDisplayTimeZone } from '@/lib/date/timeZone'
import { i18n } from '@/plugins/i18n'
import type { DisplayDateFormat } from '@/lib/date/formats'
import { getLegendLineIndex, getRunAge, type DisplayRun } from './displayRuns'

type Translate = (key: string, named?: Record<string, unknown>) => string

/** "24 Dec 2026, 01:00 CET", in the display time zone */
export function formatRunDate(
  date: Date,
  locale = i18n.global.locale.value,
  format: DisplayDateFormat = 'tableDateTime',
): string {
  const text = formatDisplayDate(date, format, locale)
  const zone = getTimeZoneShortName(date, getDisplayTimeZone(), locale)
  return zone ? `${text} ${zone}` : text
}

/** "T0 24 Dec 2026, 01:00 CET" */
export function formatRunT0(
  run: DisplayRun,
  t: Translate,
  locale?: string,
): string {
  return t('runLine.t0', { date: formatRunDate(run.t0, locale) })
}

// A date this near can only be of one year
const HALF_A_YEAR_IN_MS = 180 * 24 * 60 * 60 * 1000

/** "T0 24 Dec, 01:00 CET"; with the year when it is not near */
export function formatRunShortT0(
  run: DisplayRun,
  now: Date,
  t: Translate,
  locale?: string,
): string {
  const isNear = Math.abs(now.getTime() - run.t0.getTime()) < HALF_A_YEAR_IN_MS
  if (!isNear) return formatRunT0(run, t, locale)
  return t('runLine.t0', {
    date: formatRunDate(run.t0, locale, 'shortDateTime'),
  })
}

/** "18 h old", or "in 2 h" for a T0 that is still to come */
export function formatRunAge(run: DisplayRun, now: Date, t: Translate): string {
  const { value, unit, ahead } = getRunAge(run.t0, now)
  const age = t(`runLine.${unit}`, { n: value })
  return t(ahead ? 'runLine.ahead' : 'runLine.old', { age })
}

/** "Current" or "Non-current"; nothing when that is not known */
export function formatRunStatus(
  run: DisplayRun,
  t: Translate,
): string | undefined {
  if (run.isCurrent === undefined) return undefined
  return t(run.isCurrent ? 'workflow.current' : 'workflow.nonCurrent')
}

/** "[1] Coastal model · T0 24 Dec 2026, 01:00 CET · Current" */
export function formatRunSummary(
  run: DisplayRun,
  t: Translate,
  locale?: string,
): string {
  const parts = [
    run.name,
    run.isWhatIf && t('runNotice.whatIf'),
    formatRunT0(run, t, locale),
    formatRunStatus(run, t),
  ]
  const text = parts.filter(Boolean).join(' · ')
  return run.index === undefined ? text : `[${run.index}] ${text}`
}

/**
 * The forecast legend of the backend, one line per run index, with the lines
 * of the known runs replaced by their summary. Lines of other runs stay as
 * the backend wrote them, also those of an index that is not of one run: such
 * runs have no index.
 */
export function replaceRunsInForecastLegend(
  forecastLegend: string | undefined,
  runs: DisplayRun[],
  summary: (run: DisplayRun) => string,
): string | undefined {
  const runOfIndex = new Map<number, DisplayRun>()
  for (const run of runs) {
    if (run.index !== undefined && !runOfIndex.has(run.index)) {
      runOfIndex.set(run.index, run)
    }
  }
  if (runOfIndex.size === 0) return forecastLegend

  const lines = forecastLegend ? forecastLegend.split('\n') : []
  const replaced = lines.map((line) => {
    const index = getLegendLineIndex(line)
    const run = index === undefined ? undefined : runOfIndex.get(index)
    if (!run) return line
    runOfIndex.delete(run.index!)
    return summary(run)
  })
  for (const run of runOfIndex.values()) replaced.push(summary(run))
  return replaced.join('\n')
}
