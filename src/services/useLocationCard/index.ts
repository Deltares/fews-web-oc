import type { Location, TimeSeriesParameter } from '@deltares/fews-pi-requests'
import { getActivePinia } from 'pinia'
import { computed, toValue, type MaybeRefOrGetter } from 'vue'
import { useI18n } from 'vue-i18n'
import { formatShortTime } from '@/lib/time/dataInfo'
import {
  getLocationCard,
  groupCrossings,
  type LocationCard,
} from '@/lib/map/locationCard'
import type { ThresholdKey } from '@/lib/thresholds/thresholdKey'
import { useLevelTexts } from '@/services/useLevelTexts'
import { usePeakText } from '@/services/usePeakText'
import { useSystemTimeStore } from '@/stores/systemTime'

export interface LocationCardText {
  name: string
  level?: { name: string; icon?: string; color?: string }
  /** "Q.sim · +2 parameters" */
  parameter: string
  /** "Peak 2.15 · 4 Jan, 13:00 · in 8 d" */
  peak: string
  /** "Not updated since 10:00" */
  stale: string
  /** All of it in one line */
  spoken: string
}

const MINUTE = 60_000

/** What the card of a location says, from what the map already has */
export function useLocationCard(
  key: MaybeRefOrGetter<ThresholdKey | undefined>,
) {
  const { t, locale } = useI18n()
  const { nameOf } = useLevelTexts()
  const { timeOf, extraOf } = usePeakText()
  const systemTime = useSystemTimeStore()
  const pinia = getActivePinia()

  // Not each second, as the texts are in minutes
  const now = computed(
    () => Math.floor(Number(systemTime.systemTime) / MINUTE) * MINUTE,
  )
  const crossings = computed(() =>
    groupCrossings(toValue(key) ?? {}, now.value),
  )

  /**
   * The name once another part of the page has loaded the parameters. Using
   * their store would ask FEWS for them.
   */
  function getParameterName(id: string): string {
    const loaded: TimeSeriesParameter[] =
      pinia?.state.value.parameters?.parameters ?? []
    const parameter = loaded.find((parameter) => parameter.id === id)
    return parameter?.name ?? parameter?.shortName ?? id
  }

  function peakOf({ crossing }: LocationCard): string {
    const value = crossing?.maxValue
    const time = timeOf(crossing?.maxValueTime, now.value)
    if (value === undefined && !time) return ''
    const peak = t('locationCard.peak')
    return [value === undefined ? peak : `${peak} ${value}`, time]
      .filter(Boolean)
      .join(' · ')
  }

  function textOf(location: Location): LocationCardText {
    const card = getLocationCard(
      location,
      crossings.value.get(location.locationId),
      toValue(key)?.levels,
    )
    const { level, crossing } = card
    const levelName = level && nameOf(level)
    const parameter = crossing
      ? [getParameterName(crossing.parameterId), extraOf(card.extra)]
          .filter(Boolean)
          .join(' · ')
      : ''
    const peak = peakOf(card)
    const since = crossing && toValue(key)?.staleSince
    const stale = since
      ? t('thresholds.notUpdated', {
          time: formatShortTime(since, new Date(now.value), locale.value),
        })
      : ''
    return {
      name: card.name,
      level: level && { ...level, name: levelName! },
      parameter,
      peak,
      stale,
      spoken: [card.name, levelName, parameter, peak, stale]
        .filter(Boolean)
        .join(', '),
    }
  }

  return { textOf }
}
