import type { Layer } from '@deltares/fews-wms-requests'
import { toDisplayDateTime } from '@/lib/date/timeZone'
import { formatDuration } from './duration'

type Translate = (key: string, named?: Record<string, unknown>) => string

/**
 * "17:00" today, "26 Dec 01:00" on another day or when the date is asked for,
 * with the year when it differs
 */
export function formatShortTime(
  date: Date,
  now: Date,
  locale: string,
  withDate = false,
): string {
  const time = toDisplayDateTime(date)
  const today = toDisplayDateTime(now)
  let format = 'd LLL yyyy HH:mm'
  if (!withDate && time.hasSame(today, 'day')) format = 'HH:mm'
  else if (time.hasSame(today, 'year')) format = 'd LLL HH:mm'
  return time.toFormat(format, { locale })
}

function parseTime(value: string | null | undefined): Date | undefined {
  if (!value) return undefined
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? undefined : date
}

export function getRunStart(layer: Layer | undefined): Date | undefined {
  return parseTime(layer?.keywordList?.[0]?.forecastTime)
}

/**
 * What the data of a layer is and how old it is, from long to short. Only what
 * FEWS says: the type "historical" also covers analyses, so it is not called
 * observed. Empty when nothing is known.
 */
export function getDataInfo(
  layer: Layer | undefined,
  now: Date,
  locale: string,
  t: Translate,
): string[] {
  const type = layer?.keywordList?.[0]?.timeSeriesType
  const runStart = getRunStart(layer)
  if (runStart) {
    const isForecast = type?.endsWith('FORECASTING')
    const run = `T0 ${formatShortTime(runStart, now, locale)}`
    const age = now.getTime() - runStart.getTime()
    const old =
      age >= 0
        ? t('timeControl.age.old', { age: formatDuration(age) })
        : undefined
    const parts = [isForecast ? t('timeControl.forecast') : undefined, run, old]
    const full = parts.filter(Boolean).join(' · ')
    const medium = [run, old].filter(Boolean).join(' · ')
    return [...new Set([full, medium, old ?? run])]
  }
  if (type?.endsWith('FORECASTING')) return [t('timeControl.forecast')]

  const newest = parseTime(layer?.lastValueTime)
  if (!type || !newest || newest > now) return []
  const age = t('timeControl.age.ago', {
    age: formatDuration(now.getTime() - newest.getTime()),
  })
  const time = t('timeControl.newest', {
    time: formatShortTime(newest, now, locale),
  })
  return [`${time} · ${age}`, age]
}
