import type { TimeWindow } from '@/lib/TimeControl/requestWindow'
import type { Series } from './timeSeries'

/** A request has whole seconds */
const toStart = (date: Date) => Math.floor(date.getTime() / 1000) * 1000

/**
 * A series with only the values in the period that is shown, as more can be
 * asked than that. The same object when it has no others.
 */
export function clipSeries(series: Series, period: TimeWindow): Series {
  const { data } = series
  // The values of a vertical profile have no time
  if (!data?.length || series.domains) return series
  const start = period.startTime ? toStart(period.startTime) : -Infinity
  const end = period.endTime?.getTime() ?? Infinity

  let from = 0
  while (from < data.length && Number(data[from].x) < start) from++
  let to = data.length
  while (to > from && Number(data[to - 1].x) > end) to--
  if (from === 0 && to === data.length) return series

  const clipped = series.clone()
  clipped.data = data.slice(from, to)
  return clipped
}

/** The part of a period that is shown */
export function clipPeriod(
  [start, end]: [Date, Date],
  { startTime, endTime }: TimeWindow = {},
): [Date, Date] {
  return [
    startTime && startTime > start ? startTime : start,
    endTime && endTime < end ? endTime : end,
  ]
}
