import type { ChartSeries } from '@/lib/charts/types/ChartSeries'
import type { SeriesLookup } from '@/lib/series/seriesHeaderName'
import {
  getLegendRunIndexes,
  getRunIndex,
  getRunKeys,
  type DisplayRun,
} from './displayRuns'

export interface SeriesRun {
  /** What tells the runs apart, also of a run that is not known */
  key: string
  run: DisplayRun | undefined
}

/**
 * The run of each series; undefined for one that is not of a run. The values can
 * be of a newer run than the task run that the display was made with. Then they
 * are of the run with their own forecast date, see `getDisplayRuns`.
 */
export function getSeriesRuns(
  series: ChartSeries[],
  getSeries: SeriesLookup,
  runs: readonly DisplayRun[],
  forecastLegend?: string,
): (SeriesRun | undefined)[] {
  const legendIndexes = getLegendRunIndexes(forecastLegend)
  return getRunKeys(series, forecastLegend).map((key, place) => {
    if (key === undefined) return undefined
    const item = series[place]
    const index = getRunIndex(item, legendIndexes)
    // Also one without a task run id beside others of its run that have one
    if (key !== `[${index}]` && !item.isPreviousRun) {
      const t0 = getSeries(item)?.header.forecastDate?.getTime()
      const newerKey = `${index}:${t0}`
      const newer = runs.find((run) => run.key === newerKey)
      if (newer) return { key: newerKey, run: newer }
    }
    const run = runs.find(
      (run) => run.taskRunId === key || `[${run.index}]` === key,
    )
    return { key, run }
  })
}
