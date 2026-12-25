import { computed, ref } from 'vue'
import type { ChartConfig } from '@/lib/charts/types/ChartConfig'
import type { Series } from '@/lib/timeseries/timeSeries'
import type { LegendItem } from './legend'
import { getThresholdLevels, type LegendLevel } from './thresholds'

export interface ThresholdsOptions {
  config: () => ChartConfig
  series: () => Record<string, Series>
  /** Not in e.g. a vertical profile */
  enabled: () => boolean
}

/**
 * The thresholds of a chart, and which of them the user hid. That is kept here
 * and not in the plot, so it survives new data, another period and a new plot.
 */
export function useThresholds(options: ThresholdsOptions) {
  const levels = computed(() =>
    options.enabled()
      ? getThresholdLevels(options.config(), options.series())
      : [],
  )
  const levelsKey = computed(() => levels.value.map(({ id }) => id).join())
  // Those of another display are shown again
  const hidden = ref<{ key: string; ids: string[] }>()
  const hiddenIds = computed<ReadonlySet<string>>(
    () =>
      new Set(hidden.value?.key === levelsKey.value ? hidden.value.ids : []),
  )

  function setHidden(changed: LegendLevel[], isHidden: boolean) {
    const ids = new Set(hiddenIds.value)
    for (const id of changed.flatMap(({ lineIds }) => lineIds)) {
      if (isHidden) ids.add(id)
      else ids.delete(id)
    }
    hidden.value = { key: levelsKey.value, ids: [...ids] }
  }

  function hideAll() {
    hidden.value = {
      key: levelsKey.value,
      ids: levels.value.map(({ id }) => id),
    }
  }

  return { levels, hiddenIds, setHidden, hideAll }
}

/** The levels of an entry of the legend, or the one of a row in its list */
export function findLegendLevels(
  items: LegendItem[],
  id: string,
): LegendLevel[] | undefined {
  for (const { id: itemId, levels } of items) {
    if (!levels) continue
    if (itemId === id) return levels
    const level = levels.find((candidate) => candidate.id === id)
    if (level) return [level]
  }
  return undefined
}
