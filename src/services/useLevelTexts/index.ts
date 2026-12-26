import { useI18n } from 'vue-i18n'
import type { ThresholdKeyLevel } from '@/lib/thresholds/thresholdKey'

/** How the map names a threshold level, in its key and in its menu */
export function useLevelTexts() {
  const { t } = useI18n()

  /** Never a bare number, which could be a count */
  function nameOf({
    name,
    severity,
  }: Pick<ThresholdKeyLevel, 'name' | 'severity'>): string {
    if (!name) return t('thresholds.severityName', { severity })
    return /^[\d.,\s]+$/.test(name)
      ? t('thresholds.numberedLevel', { name })
      : name
  }

  /** The name and the count in full, as on the button in the overview */
  function labelOf(level: ThresholdKeyLevel): string {
    const { count } = level
    const name = nameOf(level)
    if (count === undefined) return t('thresholds.levelNotCounted', { name })
    // "Level 2, 5 locations", not "Level: Level 2"
    return name === level.name
      ? t('thresholds.levelLabel', { name, count }, count)
      : `${name}, ${t('thresholds.locations', count)}`
  }

  function unitOf(count: number): string {
    return t('thresholds.levelUnit', count)
  }

  return { nameOf, labelOf, unitOf }
}
