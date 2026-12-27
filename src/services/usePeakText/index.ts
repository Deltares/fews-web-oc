import { useI18n } from 'vue-i18n'
import { toShortHumanReadableDate } from '@/lib/date'
import { extraCrossings, peakDistance } from '@/lib/thresholds/overview'

/** How the peak of a crossing is written, in the overview and on the map */
export function usePeakText() {
  const { t } = useI18n()

  /** "4 Jan, 13:00 · in 8 d"; empty without a time */
  function timeOf(time: string | undefined, now: number): string {
    const distance = peakDistance(time, now)
    if (!distance) return ''
    const age = t(`thresholds.unit.${distance.unit}`, { value: distance.value })
    const relative = distance.ahead
      ? t('thresholds.ahead', { time: age })
      : t('thresholds.passed', { time: age })
    return `${toShortHumanReadableDate(time)} · ${relative}`
  }

  /** "+2 parameters" */
  function extraOf(
    extra: ReturnType<typeof extraCrossings>,
  ): string | undefined {
    if (!extra) return undefined
    return extra.kind === 'parameter'
      ? t('thresholds.extraParameter', extra.count)
      : t('thresholds.extraCrossing', extra.count)
  }

  return { timeOf, extraOf }
}
