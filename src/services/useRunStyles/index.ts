import { computed, toValue, type MaybeRefOrGetter } from 'vue'
import { useI18n } from 'vue-i18n'
import type { ChartConfig } from '@/lib/charts/types/ChartConfig'
import { addRunStyles, type KnownPairs } from '@/lib/charts/v5/runStyles'
import type { DisplayRun } from '@/lib/runs/displayRuns'
import { formatRunDate } from '@/lib/runs/format'
import type { Series } from '@/lib/timeseries/timeSeries'
import { useDisplayDateFormat } from '@/services/useDisplayDateFormat'

export interface RunStylesOptions {
  /** The chart is shown, by the engine that can draw the patterns */
  enabled: MaybeRefOrGetter<boolean>
  charts: MaybeRefOrGetter<readonly ChartConfig[]>
  runs: MaybeRefOrGetter<readonly DisplayRun[]>
  forecastLegend: MaybeRefOrGetter<string | undefined>
  series: MaybeRefOrGetter<Record<string, Series>>
}

/** "28 Dec, 00:00"; all of it when the runs differ in the year or the zone */
export function useRunDates(
  runs: MaybeRefOrGetter<readonly Pick<DisplayRun, 't0'>[]>,
) {
  const { locale } = useI18n()
  const { d } = useDisplayDateFormat()
  const needsAll = computed(() => {
    const t0s = toValue(runs).map(({ t0 }) => t0)
    const times = new Set(t0s.map((t0) => t0.getTime()))
    const texts = new Set(t0s.map((t0) => d(t0, 'shortDateTime')))
    const years = new Set(t0s.map((t0) => d(t0, 'year')))
    return years.size > 1 || texts.size < times.size
  })
  return (t0: Date) =>
    needsAll.value ? formatRunDate(t0, locale.value) : d(t0, 'shortDateTime')
}

/** The charts of a display in which each run is recognised without its color */
export function useRunStyles(options: RunStylesOptions) {
  const { t } = useI18n()
  const formatDate = useRunDates(options.runs)
  const knownPairs: KnownPairs = new Map()
  const charts = computed(() => {
    const all = toValue(options.charts)
    if (!toValue(options.enabled)) return all
    return addRunStyles({
      charts: all,
      runs: toValue(options.runs),
      forecastLegend: toValue(options.forecastLegend),
      resources: toValue(options.series),
      getRunLabel: ({ t0, isWhatIf }) =>
        [isWhatIf ? t('runNotice.whatIf') : '', formatDate(t0)]
          .filter(Boolean)
          .join(' '),
      knownPairs,
    })
  })

  return { charts }
}
